import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { toJstDate } from './lib/jpHolidays';
import { blindIndex, createFieldCipher, maskTail } from './lib/fieldCrypto';
import { canWork, expiryAlerts, remainingToCap, renewalWindow, type Application, type Period } from './lib/residencePeriod';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
/** 特定技能 1 号の通算の上限(月) */
export const CAP_MONTHS = 60;
export const normalizeCard = (s: string) => s.normalize('NFKC').replace(/[\s-]/g, '').toUpperCase();

export function createService(db: DatabaseSync, o: { now?: () => Date; piiKey: string; indexSecret?: string }) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const cipher = createFieldCipher([{ id: 'k1', key: o.piiKey }], 'k1');
  const idx = (card: string) => blindIndex(o.indexSecret ?? o.piiKey, normalizeCard(card));
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const worker = (id: number) => { const r = db.prepare('SELECT * FROM workers WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '外国人材が見つかりません'); return r; };
  const app = (r: Row): Application | null => (r.applied_on ? { appliedOn: r.applied_on, decidedOn: r.decided_on } : null);
  const pastOf = (id: number): Period[] => (db.prepare('SELECT from_on AS "from", to_on AS "to" FROM past_periods WHERE worker_id = ? ORDER BY from_on').all(id) as Row[]) as Period[];
  const card = (r: Row, reveal: boolean) => { const plain = cipher.decrypt(r.card_enc, `workers:card:${r.id}`); return reveal ? plain : maskTail(plain, 3); };
  const view = (r: Row, reveal = false) => ({
    id: r.id, name: r.name, status: r.status, periodStart: r.period_start, validUntil: r.valid_until, card: card(r, reveal), application: app(r),
    renewalWindow: renewalWindow(r.period_start, r.valid_until),
    ...(r.status === 'tokutei1' ? { cap: remainingToCap([...pastOf(r.id), { from: r.period_start, to: today() < r.valid_until ? today() : r.valid_until }], CAP_MONTHS) } : {}),
  });

  /** 登録。在留カード番号は暗号化して保存し、同じ番号の二重登録は索引値で 409(番号は平文で保存・ログに出さない)。 */
  const add = (a: Actor, i: { name: string; status: 'tokutei1' | 'other'; periodStart: string; validUntil: string; cardNo: string; pastPeriods?: Period[] }) => write(a, () => {
    if (i.validUntil < i.periodStart) throw new AppError('invalid', '在留期限が開始日より前です');
    const card_idx = idx(i.cardNo);
    if (db.prepare('SELECT 1 FROM workers WHERE card_idx = ?').get(card_idx)) throw new AppError('conflict', '同じ在留カード番号がすでに登録されています');
    const id = Number(db.prepare("INSERT INTO workers (name, status, period_start, valid_until, card_enc, card_idx, created_at) VALUES (?, ?, ?, ?, 'pending', ?, ?)").run(i.name, i.status, i.periodStart, i.validUntil, card_idx, now().toISOString()).lastInsertRowid);
    db.prepare('UPDATE workers SET card_enc = ? WHERE id = ?').run(cipher.encrypt(normalizeCard(i.cardNo), `workers:card:${id}`), id);
    for (const p of i.pastPeriods ?? []) db.prepare('INSERT INTO past_periods (worker_id, from_on, to_on) VALUES (?, ?, ?)').run(id, p.from, p.to);
    return { id };
  });
  const get = (a: Actor, id: number, reveal = false) => {
    if (reveal && a.role !== 'admin') throw new AppError('forbidden', '在留カード番号の表示は管理者だけができます');
    return view(worker(id), reveal);
  };
  /** 更新の申請の記録。申請できるのは満了日の 3 か月前から満了日まで。 */
  const apply = (a: Actor, id: number, appliedOn: string) => write(a, () => {
    const r = worker(id);
    const w = renewalWindow(r.period_start, r.valid_until);
    if (r.applied_on && !r.decided_on) throw new AppError('conflict', 'すでに申請中です');
    if (appliedOn < w.opensOn || appliedOn > w.closesOn) throw new AppError('invalid', `更新の申請は ${w.opensOn} から ${w.closesOn} までです`, w);
    if (appliedOn > today()) throw new AppError('invalid', '申請日が未来です');
    db.prepare('UPDATE workers SET applied_on = ?, decided_on = NULL WHERE id = ?').run(appliedOn, id);
    return view(worker(id));
  });
  /** 処分の記録。許可なら新しい在留期間に切り替え、終わった期間を履歴へ。不許可なら処分の日から就労不可。 */
  const decide = (a: Actor, id: number, i: { decidedOn: string; approved: boolean; newValidUntil?: string }) => write(a, () => {
    const r = worker(id);
    if (!r.applied_on || r.decided_on) throw new AppError('conflict', '申請中ではありません');
    if (i.decidedOn < r.applied_on || i.decidedOn > today()) throw new AppError('invalid', '処分日が不正です');
    if (i.approved) {
      if (!i.newValidUntil || i.newValidUntil <= r.valid_until) throw new AppError('invalid', '許可の場合は新しい在留期限(現在より後)が必要です');
      db.prepare('INSERT INTO past_periods (worker_id, from_on, to_on) VALUES (?, ?, ?)').run(id, r.period_start, r.valid_until);
      const start = new Date(Date.parse(r.valid_until) + 86_400_000).toISOString().slice(0, 10);
      db.prepare('UPDATE workers SET period_start = ?, valid_until = ?, applied_on = NULL, decided_on = NULL WHERE id = ?').run(start, i.newValidUntil, id);
    } else db.prepare('UPDATE workers SET decided_on = ? WHERE id = ?').run(i.decidedOn, id);
    return view(worker(id));
  });
  const eligibility = (id: number, on = today()) => { const r = worker(id); return { on, ...canWork(r.valid_until, on, app(r)) }; };
  /** シフトの割り当て。就労させてよい日(期限内か特例期間)だけ。 */
  const assignShift = (a: Actor, id: number, date: string) => write(a, () => {
    const r = worker(id);
    const e = canWork(r.valid_until, date, app(r));
    if (!e.ok) throw new AppError('conflict', '在留期間が切れているため就労させられません', { reason: e.reason, validUntil: r.valid_until });
    db.prepare('INSERT OR IGNORE INTO shifts (worker_id, date) VALUES (?, ?)').run(id, date);
    return { date, reason: e.reason };
  });
  const alerts = (asOf = today(), warnDays = 30) => {
    const people = (db.prepare('SELECT * FROM workers ORDER BY id').all() as Row[]).map((r) => ({ id: String(r.id), name: r.name, periodStart: r.period_start, validUntil: r.valid_until, application: app(r) }));
    return expiryAlerts(people, asOf, warnDays).map((x) => ({ ...x, name: people.find((p) => p.id === x.id)!.name }));
  };
  const alertsCsv = (asOf?: string, warnDays?: number) => stringifyCsv([['氏名', '区分', '在留期限', '残り日数'], ...alerts(asOf, warnDays).map((x) => [x.name, x.kind, x.validUntil, x.daysLeft])], { bom: true, guardFormulas: true });
  return { add, get, apply, decide, eligibility, assignShift, alerts, alertsCsv };
}
