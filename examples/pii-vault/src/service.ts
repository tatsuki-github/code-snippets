import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { toJstDate } from './lib/jpHolidays';
import { blindIndex, createFieldCipher } from './lib/fieldCrypto';
import { maskPii } from './lib/piiMask';
import { evaluate, purgeBatch, requestDeadline, requestStatus, type Rule } from './lib/retentionPolicy';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'dpo' | 'staff' };
type Row = Record<string, any>;
/** 保存期間の規則(例。実際は法務と決める): 取引は作成から 7 年(法定)、会員情報は解約から 30 日で匿名化、問い合わせは完了から 3 年で匿名化 */
export const RULES: Rule[] = [
  { category: 'transaction', from: 'created', years: 7, onExpire: 'delete', legal: true },
  { category: 'profile', from: 'closed', days: 30, onExpire: 'anonymize' },
  { category: 'ticket', from: 'closed', years: 3, onExpire: 'anonymize' },
];
export const normalizeEmail = (s: string) => s.normalize('NFKC').trim().toLowerCase();
const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, '$1***$2');
const maskPhone = (p: string) => p.replace(/\d/g, (d, i) => (i >= p.length - 4 ? d : '*')); // 数字は末尾 4 桁だけ残す

export function createService(db: DatabaseSync, o: { now?: () => Date; piiKey: string }) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const cipher = createFieldCipher([{ id: 'k1', key: o.piiKey }], 'k1');
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const dpoOnly = (a: Actor) => { if (a.role !== 'dpo') throw new AppError('forbidden', '個人情報管理者のみの操作です'); };
  const customer = (id: number) => { const r = db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '顧客が見つかりません'); return r; };
  const dec = (r: Row, col: 'name_enc' | 'email_enc' | 'phone_enc', field: string) => (r[col] ? cipher.decrypt(r[col], `customers:${field}:${r.id}`) : null);
  const logAccess = (a: Actor, customerId: number, purpose: string, fields: string) => db.prepare('INSERT INTO access_log (customer_id, user_id, purpose, fields, at) VALUES (?, ?, ?, ?, ?)').run(customerId, a.userId, purpose, fields, now().toISOString());

  const addCustomer = (a: Actor, i: { name: string; email: string; phone: string }) => write(a, () => {
    const email = normalizeEmail(i.email);
    const idx = blindIndex(o.piiKey, email);
    if (db.prepare('SELECT 1 FROM customers WHERE email_idx = ?').get(idx)) throw new AppError('conflict', '同じメールアドレスの顧客がいます');
    const id = Number(db.prepare('INSERT INTO customers (email_idx, created_at) VALUES (?, ?)').run(idx, now().toISOString()).lastInsertRowid);
    db.prepare('UPDATE customers SET name_enc = ?, email_enc = ?, phone_enc = ? WHERE id = ?').run(cipher.encrypt(i.name, `customers:name:${id}`), cipher.encrypt(email, `customers:email:${id}`), cipher.encrypt(i.phone, `customers:phone:${id}`), id);
    return { id };
  });
  /** 顧客の表示。既定は伏せ字。元の値は個人情報管理者だけが、目的(3 文字以上)を添えて見られ、閲覧は記録される */
  const getCustomer = (a: Actor, id: number, reveal?: { purpose: string }) => write(a, () => {
    const r = customer(id);
    const base = { id, status: r.status, createdAt: r.created_at, closedAt: r.closed_at, anonymized: r.anonymized_at !== null, legalHold: !!r.legal_hold };
    if (r.anonymized_at) return { ...base, name: null, email: null, phone: null };
    if (reveal) {
      dpoOnly(a);
      if (reveal.purpose.trim().length < 3) throw new AppError('invalid', '閲覧の目的を 3 文字以上で記入してください');
      logAccess(a, id, reveal.purpose.trim(), 'name,email,phone');
      return { ...base, name: dec(r, 'name_enc', 'name'), email: dec(r, 'email_enc', 'email'), phone: dec(r, 'phone_enc', 'phone') };
    }
    const name = dec(r, 'name_enc', 'name')!;
    return { ...base, name: `${name.slice(0, 1)}${'*'.repeat(Math.max(0, name.length - 1))}`, email: maskEmail(dec(r, 'email_enc', 'email')!), phone: maskPhone(dec(r, 'phone_enc', 'phone')!) };
  });
  const closeCustomer = (a: Actor, id: number) => write(a, () => {
    const r = customer(id);
    if (r.status === 'closed') throw new AppError('conflict', 'すでに解約済みです');
    db.prepare("UPDATE customers SET status = 'closed', closed_at = ? WHERE id = ?").run(today(), id);
    return { id, closedAt: today() };
  });
  const setLegalHold = (a: Actor, id: number, hold: boolean) => write(a, () => { dpoOnly(a); customer(id); db.prepare('UPDATE customers SET legal_hold = ? WHERE id = ?').run(hold ? 1 : 0, id); return { id, legalHold: hold }; });
  const addTransaction = (a: Actor, id: number, i: { amount: number; createdAt?: string }) => write(a, () => {
    const r = customer(id);
    if (r.anonymized_at) throw new AppError('conflict', '匿名化済みの顧客です');
    return { id: Number(db.prepare('INSERT INTO transactions (customer_id, amount, created_at) VALUES (?, ?, ?)').run(id, i.amount, i.createdAt ?? today()).lastInsertRowid) };
  });
  const addTicket = (a: Actor, id: number, body: string) => write(a, () => {
    const r = customer(id);
    if (r.anonymized_at) throw new AppError('conflict', '匿名化済みの顧客です');
    const tid = Number(db.prepare('INSERT INTO tickets (customer_id, created_at) VALUES (?, ?)').run(id, now().toISOString().slice(0, 10)).lastInsertRowid);
    db.prepare('UPDATE tickets SET body_enc = ? WHERE id = ?').run(cipher.encrypt(body, `tickets:body:${tid}`), tid);
    return { id: tid };
  });
  const closeTicket = (a: Actor, ticketId: number) => write(a, () => {
    const t = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as Row | undefined;
    if (!t) throw new AppError('not_found', '問い合わせが見つかりません');
    if (t.status === 'closed') throw new AppError('conflict', 'すでに完了しています');
    db.prepare("UPDATE tickets SET status = 'closed', closed_at = ? WHERE id = ?").run(today(), ticketId);
    return { id: ticketId };
  });
  /** 問い合わせの本文。スタッフには電話・メール・カード番号などを伏せて見せ、個人情報管理者が目的つきで見ると原文 */
  const getTicket = (a: Actor, ticketId: number, reveal?: { purpose: string }) => write(a, () => {
    const t = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as Row | undefined;
    if (!t) throw new AppError('not_found', '問い合わせが見つかりません');
    if (t.anonymized_at) return { id: ticketId, status: t.status, body: null, anonymized: true };
    const body = cipher.decrypt(t.body_enc, `tickets:body:${ticketId}`);
    if (reveal) { dpoOnly(a); if (reveal.purpose.trim().length < 3) throw new AppError('invalid', '閲覧の目的を 3 文字以上で記入してください'); logAccess(a, t.customer_id, reveal.purpose.trim(), `ticket:${ticketId}`); return { id: ticketId, status: t.status, body, anonymized: false }; }
    return { id: ticketId, status: t.status, body: maskPii(body).text, anonymized: false };
  });

  // ---- 匿名化・削除の実行(保存期間の判断は retentionPolicy。ここは DB の更新だけ) ----
  const anonymizeCustomer = (id: number) => db.prepare('UPDATE customers SET name_enc = NULL, email_enc = NULL, phone_enc = NULL, email_idx = NULL, anonymized_at = ? WHERE id = ?').run(today(), id);
  const anonymizeTicket = (id: number) => db.prepare('UPDATE tickets SET body_enc = NULL, anonymized_at = ? WHERE id = ?').run(today(), id);

  const receiveRequest = (a: Actor, i: { customerId: number; type: 'access' | 'erasure' }) => write(a, () => {
    customer(i.customerId);
    const deadline = requestDeadline(today(), 30);
    return { id: Number(db.prepare('INSERT INTO requests (customer_id, type, received_on, deadline) VALUES (?, ?, ?, ?)').run(i.customerId, i.type, today(), deadline).lastInsertRowid), deadline };
  });
  const listRequests = (state?: 'open' | 'due_soon' | 'overdue') => (db.prepare("SELECT * FROM requests WHERE status = 'received' ORDER BY deadline, id").all() as Row[])
    .map((r) => ({ id: r.id, customerId: r.customer_id, type: r.type, receivedOn: r.received_on, deadline: r.deadline, ...requestStatus(r.deadline, today()) })).filter((r) => !state || r.state === state);
  /**
   * 請求の処理(個人情報管理者)。開示: 元の個人データを書き出し(閲覧を記録)。削除: 解約済みのみ。法的な保全中は拒否。
   * 会員情報・問い合わせは匿名化、取引は法定の保存期限を過ぎていれば削除、期限内なら制限して残す(retain_for_legal)
   */
  const processRequest = (a: Actor, requestId: number) => write(a, () => {
    dpoOnly(a);
    const req = db.prepare('SELECT * FROM requests WHERE id = ?').get(requestId) as Row | undefined;
    if (!req) throw new AppError('not_found', '請求が見つかりません');
    if (req.status !== 'received') throw new AppError('conflict', 'すでに処理済みです');
    const c = customer(req.customer_id);
    const finish = (status: 'completed' | 'rejected', result: object) => { db.prepare('UPDATE requests SET status = ?, result_json = ?, handled_by = ? WHERE id = ?').run(status, JSON.stringify(result), a.userId, requestId); return { id: requestId, status, ...result }; };
    if (req.type === 'access') {
      if (c.anonymized_at) return finish('completed', { data: null, note: '匿名化済みのため開示できる個人データはありません' });
      logAccess(a, c.id, `開示請求 #${requestId}`, 'name,email,phone,tickets,transactions');
      return finish('completed', { data: {
        name: dec(c, 'name_enc', 'name'), email: dec(c, 'email_enc', 'email'), phone: dec(c, 'phone_enc', 'phone'),
        tickets: (db.prepare('SELECT id, body_enc, status FROM tickets WHERE customer_id = ? AND anonymized_at IS NULL').all(c.id) as Row[]).map((t) => ({ id: t.id, status: t.status, body: cipher.decrypt(t.body_enc, `tickets:body:${t.id}`) })),
        transactions: db.prepare('SELECT id, amount, created_at AS createdAt FROM transactions WHERE customer_id = ?').all(c.id),
      } });
    }
    if (c.legal_hold) return finish('rejected', { reason: '法的な保全中のため削除できません' });
    if (c.status !== 'closed') return finish('rejected', { reason: '解約していない顧客は削除できません。先に解約してください' });
    const out = { profile: 'keep' as string, tickets: { anonymized: 0 }, transactions: { deleted: 0, restricted: 0 } };
    if (!c.anonymized_at) { const d = evaluate({ category: 'profile', createdAt: c.created_at.slice(0, 10), closedAt: c.closed_at }, today(), RULES, { erasureRequested: true }); if (d.action === 'anonymize') { anonymizeCustomer(c.id); out.profile = 'anonymized'; } }
    for (const t of db.prepare('SELECT * FROM tickets WHERE customer_id = ? AND anonymized_at IS NULL').all(c.id) as Row[]) {
      const d = evaluate({ category: 'ticket', createdAt: t.created_at, closedAt: t.closed_at }, today(), RULES, { erasureRequested: true });
      if (d.action === 'anonymize') { anonymizeTicket(t.id); out.tickets.anonymized++; }
    }
    for (const t of db.prepare('SELECT * FROM transactions WHERE customer_id = ?').all(c.id) as Row[]) {
      const d = evaluate({ category: 'transaction', createdAt: t.created_at }, today(), RULES, { erasureRequested: true });
      if (d.action === 'delete') { db.prepare('DELETE FROM transactions WHERE id = ?').run(t.id); out.transactions.deleted++; }
      else if (d.action === 'retain_for_legal') { db.prepare('UPDATE transactions SET restricted = 1 WHERE id = ?').run(t.id); out.transactions.restricted++; }
    }
    return finish('completed', out);
  });

  /** 毎日のバッチ(個人情報管理者): 保存期限を過ぎた会員情報・問い合わせを匿名化、取引を削除。法的な保全中の顧客は除く。何度流しても同じ */
  const purge = (a: Actor, limit = 1000) => write(a, () => {
    dpoOnly(a);
    const cs = db.prepare('SELECT * FROM customers WHERE anonymized_at IS NULL AND legal_hold = 0').all() as Row[];
    const profiles = purgeBatch(cs.map((c) => ({ id: String(c.id), category: 'profile', createdAt: c.created_at.slice(0, 10), closedAt: c.closed_at })), today(), RULES, limit);
    for (const p of profiles) anonymizeCustomer(Number(p.record.id));
    const ts = (db.prepare('SELECT t.* FROM tickets t JOIN customers c ON c.id = t.customer_id WHERE t.anonymized_at IS NULL AND c.legal_hold = 0').all() as Row[]);
    const tickets = purgeBatch(ts.map((t) => ({ id: String(t.id), category: 'ticket', createdAt: t.created_at, closedAt: t.closed_at })), today(), RULES, limit);
    for (const t of tickets) anonymizeTicket(Number(t.record.id));
    const xs = (db.prepare('SELECT x.* FROM transactions x JOIN customers c ON c.id = x.customer_id WHERE c.legal_hold = 0').all() as Row[]);
    const txs = purgeBatch(xs.map((x) => ({ id: String(x.id).padStart(12, '0'), category: 'transaction', createdAt: x.created_at })), today(), RULES, limit);
    for (const x of txs) db.prepare('DELETE FROM transactions WHERE id = ?').run(Number(x.record.id));
    return { anonymizedCustomers: profiles.length, anonymizedTickets: tickets.length, deletedTransactions: txs.length };
  });
  const accessLog = (a: Actor, customerId: number) => { dpoOnly(a); return db.prepare('SELECT user_id AS userId, purpose, fields, at FROM access_log WHERE customer_id = ? ORDER BY id').all(customerId); };
  return { addCustomer, getCustomer, closeCustomer, setLegalHold, addTransaction, addTicket, closeTicket, getTicket, receiveRequest, listRequests, processRequest, purge, accessLog };
}
