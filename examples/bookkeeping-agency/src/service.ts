import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { dedupeLines, normalizeText, suggestJournal, trialBalance, type Accounts, type Line, type Rule } from './lib/bookkeeping';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
const ymOf = (d: string) => d.slice(0, 7);

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const client = (id: number) => { const r = db.prepare('SELECT * FROM clients WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '顧問先が見つかりません'); return r; };
  const accounts = (): Accounts => Object.fromEntries((db.prepare('SELECT * FROM accounts').all() as Row[]).map((r) => [r.code, { name: r.name, type: r.type }]));
  const rulesOf = (clientId: number): Rule[] => (db.prepare('SELECT * FROM rules WHERE client_id = ?').all(clientId) as Row[]).map((r) => ({ id: r.id, ...(r.contains ? { contains: JSON.parse(r.contains) } : {}), ...(r.regex ? { regex: r.regex } : {}), ...(r.min_amount !== null ? { minAmount: r.min_amount } : {}), ...(r.max_amount !== null ? { maxAmount: r.max_amount } : {}), ...(r.direction ? { direction: r.direction } : {}), account: r.account, priority: r.priority }));
  const assertOpen = (c: Row, date: string) => { if (c.closed_through && ymOf(date) <= c.closed_through) throw new AppError('conflict', `${c.closed_through} までは締め済みです`); };

  const addClient = (a: Actor, name: string) => write(a, () => ({ id: Number(db.prepare('INSERT INTO clients (name) VALUES (?)').run(name).lastInsertRowid) }));
  const addRule = (a: Actor, clientId: number, r: { id: string; contains?: string[]; regex?: string; minAmount?: number; maxAmount?: number; direction?: 'out' | 'in'; account: string; priority?: number }) => write(a, () => {
    client(clientId);
    if (!accounts()[r.account]) throw new AppError('invalid', '勘定科目が見つかりません');
    if (!r.contains?.length && !r.regex) throw new AppError('invalid', 'contains か regex が必要です');
    if (r.regex) { if (r.regex.length > 200) throw new AppError('invalid', '正規表現が長すぎます'); try { new RegExp(r.regex); } catch { throw new AppError('invalid', '正規表現が不正です'); } }
    try { db.prepare('INSERT INTO rules (client_id, id, contains, regex, min_amount, max_amount, direction, account, priority) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(clientId, r.id, r.contains ? JSON.stringify(r.contains) : null, r.regex ?? null, r.minAmount ?? null, r.maxAmount ?? null, r.direction ?? null, r.account, r.priority ?? 0); }
    catch (e) { if (String((e as Error).message).includes('UNIQUE') || String((e as Error).message).includes('PRIMARY')) throw new AppError('conflict', '同じ ID のルールがあります'); throw e; }
    return { id: r.id };
  });

  /**
   * 明細の取り込み。すでに取り込んだ明細と重なる分は除く(残高つきは残高まで同じもの、残高なしは件数で突き合わせ)。
   * 締め済みの月の明細が 1 件でもあれば全体を取り込まない(422)。新しい明細ごとに仕訳の候補を作る。
   */
  const importLines = (a: Actor, clientId: number, lines: Line[]) => write(a, () => {
    const c = client(clientId);
    const closed = lines.map((l, i) => ({ i, l })).filter(({ l }) => c.closed_through && ymOf(l.date) <= c.closed_through);
    if (closed.length) throw new AppError('invalid', '締め済みの月の明細が含まれています', { lines: closed.map((x) => x.i), closedThrough: c.closed_through });
    const existing = (db.prepare('SELECT date, description, amount, balance FROM statement_lines WHERE client_id = ? AND date >= ? AND date <= ?').all(clientId, lines.reduce((m, l) => (l.date < m ? l.date : m), '9999-12-31'), lines.reduce((m, l) => (l.date > m ? l.date : m), '0000-01-01')) as Row[]).map((r): Line => ({ date: r.date, description: r.description, amount: r.amount, ...(r.balance !== null ? { balance: r.balance } : {}) }));
    const { fresh, duplicates } = dedupeLines(existing, lines);
    const rules = rulesOf(clientId);
    let review = 0;
    for (const l of fresh) {
      const lid = Number(db.prepare('INSERT INTO statement_lines (client_id, date, description, amount, balance, imported_at) VALUES (?, ?, ?, ?, ?, ?)').run(clientId, l.date, l.description, l.amount, l.balance ?? null, now().toISOString()).lastInsertRowid);
      const e = suggestJournal(l, rules, { bank: 'bank' });
      if (e.needsReview) review++;
      db.prepare("INSERT INTO entries (client_id, line_id, date, description, debit_account, credit_account, amount, rule_id, needs_review, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'suggested')").run(clientId, lid, e.date, e.description, e.debit.account, e.credit.account, e.debit.amount, e.ruleId, e.needsReview ? 1 : 0);
    }
    return { imported: fresh.length, duplicates: duplicates.length, needsReview: review };
  });
  const entry = (id: number) => { const r = db.prepare('SELECT * FROM entries WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '仕訳が見つかりません'); return r; };
  const view = (r: Row) => ({ id: r.id, date: r.date, description: r.description, debit: r.debit_account, credit: r.credit_account, amount: r.amount, ruleId: r.rule_id, needsReview: r.needs_review === 1, status: r.status, reverses: r.reverses });
  const list = (clientId: number, status?: string) => { client(clientId); return (db.prepare(`SELECT * FROM entries WHERE client_id = ? ${status ? 'AND status = ?' : ''} ORDER BY date, id`).all(...(status ? [clientId, status] : [clientId])) as Row[]).map(view); };
  /**
   * 確定。会計士が勘定科目を直せる(出金なら借方、入金なら貸方)。learn を付けると、その摘要を含むルールを顧問先に覚えさせる。
   * 仮勘定のまま(要確認)は科目を直さないと確定できない。締め済みの月は 409。
   */
  const confirm = (a: Actor, id: number, o: { account?: string; learn?: boolean } = {}) => write(a, () => {
    const e = entry(id); const c = client(e.client_id);
    if (e.status !== 'suggested') throw new AppError('conflict', `「${e.status}」の仕訳は確定できません`);
    assertOpen(c, e.date);
    const acc = accounts();
    const out = e.credit_account === 'bank';
    if (o.account !== undefined) {
      if (!acc[o.account] || o.account === 'bank') throw new AppError('invalid', '勘定科目が不正です');
      db.prepare(`UPDATE entries SET ${out ? 'debit_account' : 'credit_account'} = ?, needs_review = 0 WHERE id = ?`).run(o.account, id);
      if (o.learn) {
        const key = normalizeText(e.description);
        const rid = `learned-${e.client_id}-${key}`.slice(0, 80);
        db.prepare('INSERT OR IGNORE INTO rules (client_id, id, contains, direction, account, priority) VALUES (?, ?, ?, ?, ?, 0)').run(e.client_id, rid, JSON.stringify([key]), out ? 'out' : 'in', o.account);
      }
    } else if (e.needs_review === 1) throw new AppError('invalid', '仮勘定の仕訳は勘定科目を指定してください');
    db.prepare("UPDATE entries SET status = 'confirmed', confirmed_by = ? WHERE id = ?").run(a.userId, id);
    return view(entry(id));
  });
  /** 確定した仕訳の取り消し。元の仕訳は変えず、借方と貸方を入れ替えた打ち消しの仕訳(赤伝)を足す。締め済みの月は 409。 */
  const reverse = (a: Actor, id: number) => write(a, () => {
    const e = entry(id); const c = client(e.client_id);
    if (e.status !== 'confirmed') throw new AppError('conflict', '確定した仕訳だけ取り消せます');
    assertOpen(c, e.date);
    db.prepare("UPDATE entries SET status = 'reversed' WHERE id = ?").run(id);
    const rid = Number(db.prepare("INSERT INTO entries (client_id, line_id, date, description, debit_account, credit_account, amount, rule_id, needs_review, status, reverses, confirmed_by) VALUES (?, NULL, ?, ?, ?, ?, ?, NULL, 0, 'confirmed', ?, ?)").run(e.client_id, e.date, `取消: ${e.description}`, e.credit_account, e.debit_account, e.amount, id, a.userId).lastInsertRowid);
    return view(entry(rid));
  });
  /** 試算表。確定した仕訳(取り消しと赤伝を含む。差し引きでゼロ)だけを集計し、その月までの累計。 */
  const trial = (clientId: number, month?: string) => {
    client(clientId);
    const rows = (db.prepare("SELECT * FROM entries WHERE client_id = ? AND status IN ('confirmed', 'reversed') AND (? IS NULL OR substr(date, 1, 7) <= ?)").all(clientId, month ?? null, month ?? null) as Row[]);
    const t = trialBalance(rows.map((r) => ({ debit: { account: r.debit_account, amount: r.amount }, credit: { account: r.credit_account, amount: r.amount } })), accounts());
    return { month: month ?? null, ...t };
  };
  /** 月の締め。その月に候補のまま残った仕訳があれば 409(件数を返す)。試算表の貸借が一致していること。 */
  const close = (a: Actor, clientId: number, month: string) => write(a, () => {
    const c = client(clientId);
    if (c.closed_through && month <= c.closed_through) throw new AppError('conflict', 'すでに締め済みです');
    const pending = (db.prepare("SELECT COUNT(*) AS n FROM entries WHERE client_id = ? AND status = 'suggested' AND substr(date, 1, 7) <= ?").get(clientId, month) as Row).n as number;
    if (pending > 0) throw new AppError('conflict', '確定していない仕訳があります', { pending });
    if (!trial(clientId, month).balanced) throw new AppError('conflict', '試算表の貸借が一致しません');
    db.prepare('UPDATE clients SET closed_through = ? WHERE id = ?').run(month, clientId);
    return { closedThrough: month };
  });
  const trialCsv = (clientId: number, month?: string) => stringifyCsv([['科目', '区分', '借方', '貸方', '残高'], ...trial(clientId, month).rows.map((r) => [r.name, r.type, r.debit, r.credit, r.balance])], { bom: true, guardFormulas: true });
  return { addClient, addRule, importLines, list, confirm, reverse, trial, close, trialCsv };
}
