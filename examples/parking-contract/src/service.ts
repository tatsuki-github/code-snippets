import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { addDays, addMonths, toJstDate } from './lib/jpHolidays';
import { checkEndDate, prorate } from './lib/proration';
import { divideRound } from './lib/money';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { stringifyCsv } from './lib/csv';

export class ParkError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'ParkError'; }
}
export type Actor = { userId: number; role: 'admin' | 'staff' };
type Row = Record<string, any>;
type Status = 'applied' | 'active' | 'cancel_requested' | 'ended' | 'withdrawn';
/** 解約は 1 か月前までの申し出・月末解約(契約書の条項)。日割りは暦日数・切り捨て。 */
export const NOTICE = { noticeMonths: 1, monthEnd: true } as const;

const flow = defineMachine<Status, 'activate' | 'withdraw' | 'cancel' | 'revoke_cancel' | 'close', undefined>({
  initial: 'applied',
  final: ['ended', 'withdrawn'],
  transitions: [
    { from: 'applied', event: 'activate', to: 'active' },
    { from: 'applied', event: 'withdraw', to: 'withdrawn' },
    { from: 'active', event: 'cancel', to: 'cancel_requested' },
    { from: 'cancel_requested', event: 'revoke_cancel', to: 'active' },
    { from: 'cancel_requested', event: 'close', to: 'ended' },
  ],
});
const LIVE = "('applied', 'active', 'cancel_requested')";
const monthStart = (m: string) => `${m}-01`;
const monthEnd = (m: string) => addDays(addMonths(monthStart(m), 1), -1);

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const today = () => toJstDate(now());
  const need = (a: Actor) => { if (a.role !== 'admin' && a.role !== 'staff') throw new ParkError('forbidden', 'この操作を行う権限がありません'); };
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const contract = (id: string) => { const c = db.prepare('SELECT * FROM contracts WHERE id = ?').get(id) as Row | undefined; if (!c) throw new ParkError('not_found', '契約が見つかりません'); return c; };
  /** 状態の更新は「いまの状態のときだけ」(同時操作で二重に遷移させない)。 */
  const move = (c: Row, e: Parameters<typeof flow.next>[1], set = '', ...args: SQLInputValue[]) => {
    let next: Status;
    try { next = flow.next(c.status, e); } catch (err) { if (err instanceof TransitionError) throw new ParkError('conflict', `「${c.status}」の契約では、この操作はできません`); throw err; }
    const r = db.prepare(`UPDATE contracts SET status = ?${set} WHERE id = ? AND status = ?`).run(next, ...args, c.id, c.status);
    if (r.changes === 0) throw new ParkError('conflict', '他の操作と競合しました。やり直してください');
    return next;
  };
  const view = (c: Row) => ({ id: c.id, number: c.number, spaceId: c.space_id, customerName: c.customer_name, status: c.status, monthlyRent: c.monthly_rent, startOn: c.start_on, endOn: c.end_on });
  const charges = (id: string) => (db.prepare('SELECT id, month, kind, amount, days, status, paid_on FROM charges WHERE contract_id = ? ORDER BY month, id').all(id) as Row[]).map((x) => ({ ...x }));

  /** 申込。区画の空き(同じ期間に申込・契約が無い)を確認し、月額を固定する。解約予定の区画は、解約日の翌日以降なら申し込める。 */
  const apply = (a: Actor, i: { spaceId: number; customerName: string; startOn: string }) => {
    need(a);
    if (i.startOn < today()) throw new ParkError('invalid', '開始日が過去の日付です');
    return write(a, () => {
      const s = db.prepare('SELECT * FROM spaces WHERE id = ?').get(i.spaceId) as Row | undefined;
      if (!s) throw new ParkError('not_found', '区画が見つかりません');
      if (s.unusable) throw new ParkError('conflict', 'この区画は使用できません');
      const clash = db.prepare(`SELECT number, end_on FROM contracts WHERE space_id = ? AND status IN ${LIVE} AND (end_on IS NULL OR end_on >= ?)`).get(i.spaceId, i.startOn) as Row | undefined;
      if (clash) throw new ParkError('conflict', clash.end_on ? `この区画は ${clash.end_on} まで契約があります(${addDays(clash.end_on, 1)} から申込可)` : 'この区画は契約中です', { availableFrom: clash.end_on ? addDays(clash.end_on, 1) : null });
      const id = randomUUID();
      const { number } = issueNumber(db, { prefix: 'PK', period: 'month', width: 4 }, now());
      db.prepare("INSERT INTO contracts (id, number, space_id, customer_name, status, monthly_rent, start_on, created_at) VALUES (?, ?, ?, ?, 'applied', ?, ?, ?)").run(id, number, i.spaceId, i.customerName, s.monthly_rent, i.startOn, iso());
      return view(contract(id));
    });
  };
  /** 契約の開始(書類と初期費用の確認後)。初回の請求は「初月の日割り + 翌月分」を月ごとの行で作る。 */
  const activate = (a: Actor, id: string) => {
    need(a);
    return write(a, () => {
      const c = contract(id);
      move(c, 'activate');
      const until = monthEnd(addMonths(c.start_on, 1).slice(0, 7));
      for (const l of prorate(c.monthly_rent, c.start_on, until).lines) {
        db.prepare("INSERT INTO charges (contract_id, month, kind, amount, days, status) VALUES (?, ?, 'initial', ?, ?, 'unpaid')").run(id, l.month, l.amount, l.days);
      }
      return { contract: view(contract(id)), charges: charges(id) };
    });
  };
  const withdraw = (a: Actor, id: string) => { need(a); return write(a, () => { move(contract(id), 'withdraw'); return view(contract(id)); }); };

  /** 月次の請求を作る(同じ月に 2 回実行しても重複しない)。解約月は解約日までの日割り。 */
  const runBilling = (a: Actor, month: string) => {
    need(a);
    return write(a, () => {
      const from = monthStart(month), to = monthEnd(month);
      const live = db.prepare("SELECT * FROM contracts WHERE status IN ('active', 'cancel_requested') AND start_on <= ? AND (end_on IS NULL OR end_on >= ?)").all(to, from) as Row[];
      let created = 0;
      for (const c of live) {
        if (db.prepare("SELECT 1 FROM charges WHERE contract_id = ? AND month = ? AND kind IN ('initial', 'monthly')").get(c.id, month)) continue;
        const r = prorate(c.monthly_rent, c.start_on > from ? c.start_on : from, c.end_on && c.end_on < to ? c.end_on : to);
        db.prepare("INSERT INTO charges (contract_id, month, kind, amount, days, status) VALUES (?, ?, 'monthly', ?, ?, 'unpaid')").run(c.id, month, r.total, r.lines[0]!.days);
        created++;
      }
      return { month, created };
    });
  };

  /**
   * 解約の申し出。予告期間・月末の条件を満たさない日は 422(最短の日を返す)。
   * 解約日より後の月の請求は、未入金なら取り消し、入金済みなら返金(負の請求)を作る。
   */
  const cancel = (a: Actor, id: string, endOn: string) => {
    need(a);
    return write(a, () => {
      const c = contract(id);
      const req = today();
      const ok = checkEndDate(req, endOn, NOTICE);
      if (!ok.ok) throw new ParkError('invalid', ok.reason === 'too_early' ? `解約日は ${ok.earliest} 以降にしてください(1 か月前までの申し出)` : '解約日は月末にしてください', { earliest: ok.earliest });
      if (endOn < c.start_on) throw new ParkError('invalid', '解約日が開始日より前です');
      move(c, 'cancel', ', end_on = ?, cancel_requested_on = ?', endOn, req);
      const after = db.prepare("SELECT * FROM charges WHERE contract_id = ? AND month > ? AND kind IN ('initial', 'monthly') AND status <> 'void'").all(id, endOn.slice(0, 7)) as Row[];
      for (const ch of after) {
        if (ch.status === 'unpaid') db.prepare("UPDATE charges SET status = 'void' WHERE id = ?").run(ch.id);
        else db.prepare("INSERT INTO charges (contract_id, month, kind, amount, days, status) VALUES (?, ?, 'refund', ?, ?, 'unpaid')").run(id, ch.month, -ch.amount, ch.days);
      }
      return { contract: view(contract(id)), charges: charges(id) };
    });
  };
  /** 解約の撤回(解約日より前に限る)。返金・取り消した請求は戻さないので、未精算の返金だけ取り消し、必要な月は月次の請求で作り直す。 */
  const revokeCancel = (a: Actor, id: string) => {
    need(a);
    return write(a, () => {
      const c = contract(id);
      if (c.end_on && c.end_on < today()) throw new ParkError('conflict', '解約日を過ぎているため撤回できません');
      const paidRefund = db.prepare("SELECT 1 FROM charges WHERE contract_id = ? AND kind = 'refund' AND status = 'paid'").get(id);
      if (paidRefund) throw new ParkError('conflict', '返金済みのため撤回できません。新しく申し込んでください');
      move(c, 'revoke_cancel', ', end_on = NULL, cancel_requested_on = NULL');
      db.prepare("DELETE FROM charges WHERE contract_id = ? AND kind = 'refund' AND status = 'unpaid'").run(id);
      // 取り消した前払い分を元に戻す(入金待ちに戻す)
      db.prepare("UPDATE charges SET status = 'unpaid' WHERE contract_id = ? AND kind IN ('initial', 'monthly') AND status = 'void'").run(id);
      return { contract: view(contract(id)), charges: charges(id) };
    });
  };
  /** 夜間処理: 解約日を過ぎた契約を終了にする。 */
  const closeEnded = (a: Actor) => {
    need(a);
    return write(a, () => {
      const rows = db.prepare("SELECT * FROM contracts WHERE status = 'cancel_requested' AND end_on < ?").all(today()) as Row[];
      for (const c of rows) move(c, 'close');
      return { closed: rows.length };
    });
  };
  /** 入金(返金は支払い)の記録。 */
  const markPaid = (a: Actor, chargeId: number) => {
    need(a);
    return write(a, () => {
      const r = db.prepare("UPDATE charges SET status = 'paid', paid_on = ? WHERE id = ? AND status = 'unpaid'").run(today(), chargeId);
      if (r.changes === 0) throw new ParkError('conflict', '入金待ちの請求ではありません');
      return { id: chargeId, status: 'paid' };
    });
  };

  /** 区画の状況(指定日時点)。空き・申込中・契約中・解約予定(次に申し込める日つき)・使用不可。 */
  const spaces = (a: Actor, lotId: number, on: string) => {
    need(a);
    return (db.prepare('SELECT * FROM spaces WHERE lot_id = ? ORDER BY label').all(lotId) as Row[]).map((s) => {
      if (s.unusable) return { id: s.id, label: s.label, state: 'unusable', availableFrom: null };
      const c = db.prepare(`SELECT * FROM contracts WHERE space_id = ? AND status IN ${LIVE} AND (end_on IS NULL OR end_on >= ?) ORDER BY start_on DESC LIMIT 1`).get(s.id, on) as Row | undefined;
      if (!c) return { id: s.id, label: s.label, state: 'vacant', availableFrom: on };
      const state = c.status === 'applied' ? 'applied' : c.status === 'cancel_requested' ? 'ending' : 'contracted';
      return { id: s.id, label: s.label, state, availableFrom: c.end_on ? addDays(c.end_on, 1) : null };
    });
  };

  /**
   * 管理会社への送金。その月の請求のうち、入金済み(返金は支払済み)でまだ送金していないものを集め、
   * 管理手数料(合計に対して 1 回、切り捨て)と振込手数料を引く。月の締め後の遅れた入金は、次の送金で追加分として送る。
   */
  const remit = (a: Actor, companyId: number, month: string) => {
    need(a);
    return write(a, () => {
      const co = db.prepare('SELECT * FROM companies WHERE id = ?').get(companyId) as Row | undefined;
      if (!co) throw new ParkError('not_found', '管理会社が見つかりません');
      const lines = db.prepare(`SELECT ch.* FROM charges ch JOIN contracts c ON c.id = ch.contract_id JOIN spaces s ON s.id = c.space_id JOIN lots l ON l.id = s.lot_id
        WHERE l.company_id = ? AND ch.month = ? AND ch.status = 'paid' AND ch.id NOT IN (SELECT charge_id FROM remittance_lines) ORDER BY ch.id`).all(companyId, month) as Row[];
      if (lines.length === 0) throw new ParkError('conflict', '送金する入金がありません');
      const gross = lines.reduce((n, l) => n + l.amount, 0);
      const fee = gross > 0 ? divideRound(gross * co.fee_bps, 10_000, 'floor') : 0;
      const transferFee = gross - fee > co.transfer_fee ? co.transfer_fee : 0;
      const net = gross - fee - transferFee;
      if (net < 0) throw new ParkError('conflict', '返金が入金を上回るため、送金できません(相殺の方法を確認してください)', { gross, fee });
      const { number } = issueNumber(db, { prefix: 'RM', period: 'month', width: 4 }, now());
      const rid = Number(db.prepare('INSERT INTO remittances (number, company_id, month, gross, fee, transfer_fee, net, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(number, companyId, month, gross, fee, transferFee, net, iso()).lastInsertRowid);
      for (const l of lines) db.prepare('INSERT INTO remittance_lines (remittance_id, charge_id) VALUES (?, ?)').run(rid, l.id);
      return { id: rid, number, month, gross, fee, transferFee, net, lines: lines.length };
    });
  };
  /** 送金明細(管理会社へ送る CSV)。 */
  const remittanceCsv = (a: Actor, rid: number) => {
    need(a);
    const r = db.prepare('SELECT * FROM remittances WHERE id = ?').get(rid) as Row | undefined;
    if (!r) throw new ParkError('not_found', '送金が見つかりません');
    const KIND: Record<string, string> = { initial: '初回', monthly: '月額', refund: '返金' };
    const rows = (db.prepare(`SELECT c.number, l.name AS lot, s.label, c.customer_name, ch.kind, ch.days, ch.amount, ch.paid_on FROM remittance_lines rl JOIN charges ch ON ch.id = rl.charge_id
      JOIN contracts c ON c.id = ch.contract_id JOIN spaces s ON s.id = c.space_id JOIN lots l ON l.id = s.lot_id WHERE rl.remittance_id = ? ORDER BY l.name, s.label, ch.id`).all(rid) as Row[])
      .map((x) => [x.number, x.lot, x.label, x.customer_name, KIND[x.kind], x.days, x.amount, x.paid_on]);
    return stringifyCsv([
      ['送金番号', r.number, '対象月', r.month], [],
      ['契約番号', '駐車場', '区画', '契約者', '種別', '日数', '金額', '入金日'], ...rows, [],
      ['入金合計', r.gross], ['管理手数料', -r.fee], ['振込手数料', -r.transfer_fee], ['送金額', r.net],
    ], { bom: true });
  };
  const get = (a: Actor, id: string) => { need(a); return { contract: view(contract(id)), charges: charges(id) }; };
  return { apply, activate, withdraw, runBilling, cancel, revokeCancel, closeEnded, markPaid, spaces, remit, remittanceCsv, get };
}
