import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { freeMinutesFor, parkingFee, type FreeRule, type Tariff } from './lib/parkingFee';
import { sqliteIdempotency } from './lib/sqliteIdempotency';
import { toJstDate } from './lib/jpHolidays';

export class MallError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'MallError'; }
}
export type Actor = { userId: number; role: 'admin' | 'staff' | 'member' };
type Row = Record<string, any>;

/** 料金表(昼 30 分 300 円・夜 60 分 100 円、15 分以内無料、24 時間最大 2,000 円)と、お買い上げの無料時間。 */
export const TARIFF: Tariff = { bands: [{ from: '08:00', to: '23:00', unitMin: 30, price: 300 }, { from: '23:00', to: '08:00', unitMin: 60, price: 100 }], graceMin: 15, maxPer24h: 2000 };
export const PURCHASE_RULES: FreeRule[] = [{ minAmount: 2000, freeMin: 120 }, { minAmount: 5000, freeMin: 180 }];
/** 映画の鑑賞は 3 時間を加算。無料時間は合計で 5 時間まで。 */
export const CINEMA_MIN = 180;
export const FREE_CAP_MIN = 300;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const idem = sqliteIdempotency(db, { now: () => now().getTime() });
  const need = (a: Actor, ...roles: Actor['role'][]) => { if (a.role !== 'admin' && !roles.includes(a.role)) throw new MallError('forbidden', 'この操作を行う権限がありません'); };
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const session = (ticket: string) => { const s = db.prepare('SELECT * FROM parking_sessions WHERE ticket_no = ?').get(ticket) as Row | undefined; if (!s) throw new MallError('not_found', '駐車券が見つかりません'); return s; };

  const enter = (a: Actor, ticketNo: string) => {
    need(a, 'staff');
    return write(a, () => {
      if (db.prepare('SELECT 1 FROM parking_sessions WHERE ticket_no = ?').get(ticketNo)) throw new MallError('conflict', 'この駐車券は登録済みです');
      db.prepare("INSERT INTO parking_sessions (id, ticket_no, entered_at, status) VALUES (?, ?, ?, 'parked')").run(randomUUID(), ticketNo, iso());
      return { ticketNo, enteredAt: iso() };
    });
  };
  /** 会員が駐車券(QR)を読み取って自分の駐車にひも付ける。別の会員がひも付け済みなら 409。 */
  const link = (a: Actor, ticketNo: string) => {
    need(a, 'member');
    return write(a, () => {
      const s = session(ticketNo);
      if (s.status !== 'parked') throw new MallError('conflict', '出庫済みの駐車券です');
      const r = db.prepare('UPDATE parking_sessions SET member_id = ? WHERE id = ? AND (member_id IS NULL OR member_id = ?)').run(a.userId, s.id, a.userId);
      if (r.changes === 0) throw new MallError('conflict', 'この駐車券は別の会員が登録しています');
      return { ticketNo, linked: true };
    });
  };
  /** レシートの登録(インフォメーションの係員)。同じテナントの同じ番号は 1 回だけ。購入時刻が未来のものは不可。 */
  const addReceipt = (a: Actor, i: { memberId: number; tenantId: number; receiptNo: string; amount: number; purchasedAt: string }) => {
    need(a, 'staff');
    if (Date.parse(i.purchasedAt) > now().getTime()) throw new MallError('invalid', '購入日時が未来です');
    return write(a, () => {
      if (!db.prepare('SELECT 1 FROM tenants WHERE id = ?').get(i.tenantId)) throw new MallError('invalid', 'テナントが見つかりません');
      try {
        const id = Number(db.prepare('INSERT INTO receipts (member_id, tenant_id, receipt_no, amount, purchased_at, created_by) VALUES (?, ?, ?, ?, ?, ?)').run(i.memberId, i.tenantId, i.receiptNo, i.amount, i.purchasedAt, a.userId).lastInsertRowid);
        return { id };
      } catch (e) {
        if (/UNIQUE/.test((e as Error).message)) throw new MallError('conflict', 'このレシートは登録済みです');
        throw e;
      }
    });
  };

  /**
   * 精算額の計算。駐車中に購入したレシート(まだ他の駐車に使っていないもの)だけを数える。
   * 映画館以外の合計で段階の無料時間を 1 つ、映画館のレシートがあれば 3 時間を加算し、合計 5 時間まで。
   */
  const quoteOf = (s: Row, at: Date) => {
    const rs = s.member_id ? (db.prepare('SELECT r.*, t.cinema FROM receipts r JOIN tenants t ON t.id = r.tenant_id WHERE r.member_id = ? AND r.session_id IS NULL AND r.purchased_at >= ? AND r.purchased_at <= ?').all(s.member_id, s.entered_at, at.toISOString()) as Row[]) : [];
    const shopping = rs.filter((r) => !r.cinema).reduce((n, r) => n + r.amount, 0);
    const cinema = rs.some((r) => r.cinema);
    const freeMin = Math.min(FREE_CAP_MIN, freeMinutesFor(shopping, PURCHASE_RULES) + (cinema ? CINEMA_MIN : 0));
    const fee = parkingFee(new Date(s.entered_at), at, TARIFF, { freeMin });
    return { ticketNo: s.ticket_no, enteredAt: s.entered_at, stayMin: fee.stayMin, shoppingAmount: shopping, cinema, freeMin, fee: fee.fee, capped: fee.capped, receiptIds: rs.map((r) => r.id as number) };
  };
  const quote = (a: Actor, ticketNo: string) => {
    const s = session(ticketNo);
    if (a.role === 'member' && s.member_id !== a.userId) throw new MallError('not_found', '駐車券が見つかりません');
    if (s.status === 'exited') return { ticketNo, exited: true, fee: s.fee, freeMin: s.free_min };
    return quoteOf(s, now());
  };
  /**
   * 精算・出庫(精算機から)。Idempotency-Key 必須: 通信が切れて精算機が再送しても、二重に精算せず同じ結果を返す。
   * 使ったレシートはこの駐車に結び付け、別の駐車の割引に使えないようにする。
   */
  const exit = (a: Actor, ticketNo: string, key: string) => {
    need(a, 'staff');
    return withActor(db, `user:${a.userId}`, () => idem.run(`exit:${a.userId}`, key, ticketNo, () => {
      const s = session(ticketNo);
      if (s.status !== 'parked') throw new MallError('conflict', '出庫済みの駐車券です');
      const q = quoteOf(s, now());
      const upd = db.prepare("UPDATE parking_sessions SET status = 'exited', exited_at = ?, fee = ?, free_min = ? WHERE id = ? AND status = 'parked'").run(iso(), q.fee, q.freeMin, s.id);
      if (upd.changes === 0) throw new MallError('conflict', '出庫済みの駐車券です');
      for (const id of q.receiptIds) db.prepare('UPDATE receipts SET session_id = ? WHERE id = ? AND session_id IS NULL').run(s.id, id);
      return { ...q, exitedAt: iso() };
    }));
  };

  const createCoupon = (a: Actor, i: { title: string; tenantId: number; validFrom: string; validTo: string; perMember: number; totalLimit: number }) => {
    need(a);
    if (i.validTo < i.validFrom) throw new MallError('invalid', '有効期間の終わりが始まりより前です');
    return write(a, () => ({ id: Number(db.prepare('INSERT INTO coupons (title, tenant_id, valid_from, valid_to, per_member, total_limit) VALUES (?, ?, ?, ?, ?, ?)').run(i.title, i.tenantId, i.validFrom, i.validTo, i.perMember, i.totalLimit).lastInsertRowid) }));
  };
  /** クーポンの取得(先着)。発行数の上限は「上限未満のときだけ 1 増やす」更新で守る(同時に取得しても超えない)。 */
  const claim = (a: Actor, couponId: number) => {
    need(a, 'member');
    return write(a, () => {
      const c = db.prepare('SELECT * FROM coupons WHERE id = ?').get(couponId) as Row | undefined;
      if (!c) throw new MallError('not_found', 'クーポンが見つかりません');
      const d = toJstDate(now());
      if (d < c.valid_from || d > c.valid_to) throw new MallError('conflict', '配布期間外です');
      const mine = (db.prepare('SELECT COUNT(*) AS n FROM coupon_claims WHERE coupon_id = ? AND member_id = ?').get(couponId, a.userId) as Row).n;
      if (mine >= c.per_member) throw new MallError('conflict', `お一人様 ${c.per_member} 枚までです`);
      if (db.prepare('UPDATE coupons SET issued = issued + 1 WHERE id = ? AND issued < total_limit').run(couponId).changes === 0) throw new MallError('conflict', '配布枚数の上限に達しました');
      const id = randomUUID();
      db.prepare('INSERT INTO coupon_claims (id, coupon_id, member_id, claimed_at) VALUES (?, ?, ?, ?)').run(id, couponId, a.userId, iso());
      return { claimId: id, validTo: c.valid_to };
    });
  };
  /** 店頭での使用(係員が会員の画面の QR を読む)。1 回だけ、有効期間内(日本時間の日付)。 */
  const redeem = (a: Actor, claimId: string) => {
    need(a, 'staff');
    return write(a, () => {
      const cl = db.prepare('SELECT cl.*, c.valid_to, c.valid_from, c.title FROM coupon_claims cl JOIN coupons c ON c.id = cl.coupon_id WHERE cl.id = ?').get(claimId) as Row | undefined;
      if (!cl) throw new MallError('not_found', 'クーポンが見つかりません');
      if (toJstDate(now()) > cl.valid_to) throw new MallError('conflict', '有効期限切れです');
      if (db.prepare('UPDATE coupon_claims SET redeemed_at = ?, redeemed_by = ? WHERE id = ? AND redeemed_at IS NULL').run(iso(), a.userId, claimId).changes === 0) throw new MallError('conflict', '使用済みです');
      return { claimId, title: cl.title, redeemedAt: iso() };
    });
  };
  return { enter, link, addReceipt, quote, exit, createCoupon, claim, redeem };
}
