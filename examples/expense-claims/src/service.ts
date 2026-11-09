import type { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { issueNumber } from './lib/documentNumber';
import { appendEvent, verifyChain } from './lib/hashChain';
import { IdempotencyConflictError, sqliteIdempotency } from './lib/sqliteIdempotency';
import { judgeDeduction, summarizeDeduction, type Judgement, type Kind } from './lib/invoiceDeduction';
import { parseInvoiceNumber } from './lib/invoiceNumber';
import { addDays, toJstDate } from './lib/jpHolidays';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Role = 'employee' | 'approver' | 'accounting' | 'admin';
export type Actor = { userId: number; role: Role };
type Row = Record<string, any>;

/** 経費規程(例): 領収書は 3,000 円以上で必須(帳簿のみで足りる支払いを除く)・申請は 90 日以内・10 万円を超える申請は管理者が承認・飲食は 1 人 5,000 円以下なら会議費。 */
export const POLICY = { receiptFrom: 3000, windowDays: 90, approverLimit: 100_000, mealPerHead: 5000 };
export const CATEGORIES = {
  train_bus: { label: '電車・バス', account: '旅費交通費', kind: 'publicTransport' },
  taxi: { label: 'タクシー', account: '旅費交通費', kind: 'normal' },
  lodging: { label: '宿泊費', account: '旅費交通費', kind: 'normal' },
  per_diem: { label: '日当', account: '旅費交通費', kind: 'travelAllowance' },
  commute: { label: '通勤手当', account: '旅費交通費', kind: 'commute' },
  meal: { label: '飲食(会議・接待)', account: '会議費', kind: 'normal' },
  supplies: { label: '消耗品', account: '消耗品費', kind: 'normal' },
  communication: { label: '通信費', account: '通信費', kind: 'normal' },
  other: { label: 'その他', account: '雑費', kind: 'normal' },
} as const satisfies Record<string, { label: string; account: string; kind: Kind }>;
export type Category = keyof typeof CATEGORIES;
const BOOK_ONLY: readonly Kind[] = ['travelAllowance', 'commute', 'ticket'];

type ClaimStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'paid';
type ClaimEvent = 'submit' | 'withdraw' | 'approve' | 'reject' | 'revise' | 'pay';
export const claimMachine = defineMachine<ClaimStatus, ClaimEvent, { amount: number; role: Role }>({
  initial: 'draft', final: ['paid'],
  transitions: [
    { from: 'draft', event: 'submit', to: 'submitted' }, { from: 'submitted', event: 'withdraw', to: 'draft' },
    { from: 'submitted', event: 'approve', to: 'approved', guard: (c) => (c.amount > POLICY.approverLimit && c.role !== 'admin' ? `${POLICY.approverLimit.toLocaleString('ja-JP')} 円を超える申請は管理者の承認が必要です` : true) },
    { from: 'submitted', event: 'reject', to: 'rejected' }, { from: 'rejected', event: 'revise', to: 'draft' }, { from: 'approved', event: 'pay', to: 'paid' },
  ],
});
export const advanceMachine = defineMachine<'requested' | 'issued' | 'settled', 'issue' | 'settle'>({ initial: 'requested', final: ['settled'], transitions: [{ from: 'requested', event: 'issue', to: 'issued' }, { from: 'issued', event: 'settle', to: 'settled' }] });

const TENANT = 'main';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export function createService(db: DatabaseSync, o: { now?: () => Date; smallAmount?: boolean } = {}) {
  const now = o.now ?? (() => new Date());
  const smallAmount = o.smallAmount ?? true; // 基準期間の課税売上高 1 億円以下の事業者(少額特例の対象)
  const idem = sqliteIdempotency(db, { now: () => now().getTime() });
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const isStaff = (a: Actor) => a.role === 'accounting' || a.role === 'admin';
  const need = (a: Actor, ...roles: Role[]) => { if (!roles.includes(a.role)) throw new AppError('forbidden', 'この操作の権限がありません'); };
  const step = <S extends string, E extends string, C>(m: { next: (s: S, e: E, c?: C) => S }, s: S, e: E, c?: C): S => { try { return m.next(s, e, c); } catch (x) { if (x instanceof TransitionError) throw new AppError('conflict', x.message); throw x; } };
  const emailOf = (id: number) => (db.prepare('SELECT email FROM users WHERE id = ?').get(id) as Row | undefined)?.email as string | undefined;
  const log = (a: Actor, type: string, subject: string, payload: unknown) => appendEvent(db, TENANT, { at: now().toISOString(), actor: `user:${a.userId}`, type, subject, payload });

  /** 控えに無い番号は undefined(未照会。暫定の適格として扱い、承認の前に経理が照会する)。 */
  const registry = (digits: string) => { const r = db.prepare('SELECT registered_on AS registeredOn, revoked_on AS revokedOn FROM invoice_registry WHERE digits = ?').get(digits) as Row | undefined; return r ? { registeredOn: r.registeredOn as string, ...(r.revokedOn ? { revokedOn: r.revokedOn as string } : {}) } : undefined; };
  const registered = (invoiceNo: string | null) => { if (!invoiceNo) return false; const n = parseInvoiceNumber(invoiceNo); return n.valid && registry(n.digits) !== undefined; };
  /** 明細 1 行の控除判定。 */
  const judge = (l: Row): Judgement => judgeDeduction({ date: l.date, amount: l.amount, rate: l.rate, kind: CATEGORIES[l.category as Category].kind, ...(l.invoice_no ? { invoiceNo: l.invoice_no } : {}), documentSaved: !!l.receipt_sha256 }, { smallAmount, registry });
  const accountOf = (category: Category, amount: number, attendees: number | null) => (category === 'meal' ? (Math.floor(amount / (attendees ?? 1)) <= POLICY.mealPerHead ? '会議費' : '交際費') : CATEGORIES[category].account);

  const claimRow = (id: number) => { const r = db.prepare('SELECT * FROM claims WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '申請が見つかりません'); return r; };
  const visible = (a: Actor, c: Row) => c.user_id === a.userId || (c.status !== 'draft' && (a.role === 'approver' || isStaff(a)));
  const claimFor = (a: Actor, id: number) => { const c = claimRow(id); if (!visible(a, c)) throw new AppError('not_found', '申請が見つかりません'); return c; };
  const own = (a: Actor, id: number) => { const c = claimFor(a, id); if (c.user_id !== a.userId) throw new AppError('forbidden', '申請者本人の操作です'); return c; };
  const warningsOf = (l: Row): string[] => l.vendor ? (db.prepare('SELECT c.number AS number, cl.claim_id AS claimId FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id WHERE cl.id <> ? AND cl.date = ? AND cl.amount = ? AND lower(cl.vendor) = lower(?)').all(l.id, l.date, l.amount, l.vendor) as Row[]).map((r) => `同じ日・金額・取引先の明細が既にあります(${r.number ?? `下書き ${r.claimId}`})`) : [];
  const lineView = (l: Row, live: boolean) => {
    const j = live ? judge(l) : undefined;
    const base = live ? { tax: j!.tax, basis: j!.basis, pct: j!.pct, deductible: j!.deductible, reasons: j!.reasons, requires: j!.requires, unverified: !!j!.unverified } : { tax: l.tax, basis: l.basis, pct: l.pct, deductible: l.deductible, reasons: JSON.parse(l.reasons) as string[] };
    return { id: l.id, date: l.date, category: l.category, description: l.description, vendor: l.vendor, invoiceNo: l.invoice_no, amount: l.amount, rate: l.rate, attendees: l.attendees, receipt: l.receipt_sha256, account: l.account, ...base, warnings: warningsOf(l) };
  };
  const claimView = (c: Row) => {
    const lines = (db.prepare('SELECT * FROM claim_lines WHERE claim_id = ? ORDER BY date, id').all(c.id) as Row[]).map((l) => lineView(l, c.status === 'draft' || c.status === 'rejected' || c.status === 'submitted'));
    const adv = c.advance_id ? (db.prepare('SELECT id, amount, status FROM advances WHERE id = ?').get(c.advance_id) as Row) : null;
    const total = lines.reduce((s, l) => s + l.amount, 0);
    return { id: c.id, number: c.number, applicant: emailOf(c.user_id), status: c.status, title: c.title, total, advance: adv, payable: total - (adv?.amount ?? 0), submittedAt: c.submitted_at, decidedAt: c.decided_at, decisionNote: c.decision_note, allowed: claimMachine.allowedEvents(c.status, { amount: total, role: 'admin' }), lines };
  };

  const createClaim = (a: Actor, i: { title: string; advanceId?: number }) => write(a, () => {
    if (i.advanceId !== undefined) {
      const adv = db.prepare('SELECT * FROM advances WHERE id = ?').get(i.advanceId) as Row | undefined;
      if (!adv || adv.user_id !== a.userId) throw new AppError('not_found', '仮払が見つかりません');
      if (adv.status !== 'issued') throw new AppError('conflict', '支給済みの仮払だけ精算できます');
      if (db.prepare('SELECT 1 FROM claims WHERE advance_id = ?').get(i.advanceId)) throw new AppError('conflict', 'この仮払は別の申請で精算中です');
    }
    return { id: Number(db.prepare('INSERT INTO claims (user_id, title, advance_id) VALUES (?, ?, ?)').run(a.userId, i.title, i.advanceId ?? null).lastInsertRowid) };
  });
  const editable = (c: Row) => { if (c.status !== 'draft') throw new AppError('conflict', '下書きのときだけ明細を変更できます'); };

  const addLine = (a: Actor, claimId: number, i: { date: string; category: Category; description: string; vendor?: string; invoiceNo?: string; amount: number; rate: 10 | 8 | 0; attendees?: number; receiptSha256?: string }) => write(a, () => {
    const c = own(a, claimId); editable(c);
    const t = today();
    if (i.date > t) throw new AppError('invalid', '未来の日付の明細は登録できません');
    if (i.date < addDays(t, -POLICY.windowDays)) throw new AppError('invalid', `${POLICY.windowDays} 日より前の明細は申請できません(経理に相談してください)`);
    let invoiceNo: string | null = null;
    if (i.invoiceNo) { const n = parseInvoiceNumber(i.invoiceNo); if (!n.valid) throw new AppError('invalid', '登録番号は T + 13 桁で指定してください'); invoiceNo = n.normalized; }
    if (i.category === 'meal' && !i.attendees) throw new AppError('invalid', '飲食は参加人数が必要です');
    if (i.category === 'meal' && i.attendees! > i.amount) throw new AppError('invalid', '参加人数が金額より多くなっています');
    const row = { date: i.date, category: i.category, description: i.description, vendor: i.vendor ?? '', invoice_no: invoiceNo, amount: i.amount, rate: i.rate, attendees: i.attendees ?? null, receipt_sha256: i.receiptSha256 ?? null };
    const account = accountOf(i.category, i.amount, row.attendees);
    try {
      const id = Number(db.prepare('INSERT INTO claim_lines (claim_id, date, category, description, vendor, invoice_no, amount, rate, attendees, receipt_sha256, account) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(claimId, row.date, row.category, row.description, row.vendor, row.invoice_no, row.amount, row.rate, row.attendees, row.receipt_sha256, account).lastInsertRowid);
      return lineView({ ...row, id, claim_id: claimId, account }, true);
    } catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ領収書(画像)は別の明細で使用済みです'); throw e; }
  });
  const removeLine = (a: Actor, claimId: number, lineId: number) => write(a, () => {
    const c = own(a, claimId); editable(c);
    if (db.prepare('DELETE FROM claim_lines WHERE id = ? AND claim_id = ?').run(lineId, claimId).changes === 0) throw new AppError('not_found', '明細が見つかりません');
    return { ok: true };
  });
  const removeClaim = (a: Actor, claimId: number) => write(a, () => {
    const c = own(a, claimId); editable(c);
    if (c.number) throw new AppError('conflict', '番号を発行済みの申請は削除できません');
    db.prepare('DELETE FROM claim_lines WHERE claim_id = ?').run(claimId); db.prepare('DELETE FROM claims WHERE id = ?').run(claimId);
    return { ok: true };
  });

  /** 申請の前の検査: 領収書(3,000 円以上・帳簿のみで足りる支払いを除く)と明細の有無。 */
  const problems = (c: Row): { lineId?: number; message: string }[] => {
    const lines = db.prepare('SELECT * FROM claim_lines WHERE claim_id = ?').all(c.id) as Row[]; const out: { lineId?: number; message: string }[] = [];
    if (lines.length === 0) out.push({ message: '明細がありません' });
    for (const l of lines) {
      const kind = CATEGORIES[l.category as Category].kind;
      const bookOnly = BOOK_ONLY.includes(kind) || (kind === 'publicTransport' && l.amount < 30000);
      if (!l.receipt_sha256 && l.amount >= POLICY.receiptFrom && !bookOnly) out.push({ lineId: l.id, message: `${POLICY.receiptFrom.toLocaleString('ja-JP')} 円以上は領収書が必要です(${l.description})` });
    }
    return out;
  };
  const submit = (a: Actor, id: number) => write(a, () => {
    const c = own(a, id);
    const total = (db.prepare('SELECT COALESCE(SUM(amount), 0) AS t FROM claim_lines WHERE claim_id = ?').get(id) as Row).t as number;
    const to = step(claimMachine, c.status, 'submit', { amount: total, role: a.role });
    const p = problems(c); if (p.length) throw new AppError('invalid', '申請できない明細があります', { problems: p });
    const number = c.number ?? issueNumber(db, { prefix: 'EXP', period: 'month', width: 4 }, now()).number;
    db.prepare('UPDATE claims SET status = ?, number = ?, submitted_at = ?, total = ?, decision_note = NULL WHERE id = ?').run(to, number, now().toISOString(), total, id);
    log(a, 'claim.submitted', number, { total, lines: (db.prepare('SELECT COUNT(*) AS n FROM claim_lines WHERE claim_id = ?').get(id) as Row).n });
    return claimView(claimRow(id));
  });
  const withdraw = (a: Actor, id: number) => write(a, () => {
    const c = own(a, id); const to = step(claimMachine, c.status, 'withdraw');
    db.prepare('UPDATE claims SET status = ? WHERE id = ?').run(to, id); log(a, 'claim.withdrawn', c.number, {});
    return claimView(claimRow(id));
  });
  const revise = (a: Actor, id: number) => write(a, () => {
    const c = own(a, id); const to = step(claimMachine, c.status, 'revise');
    db.prepare('UPDATE claims SET status = ? WHERE id = ?').run(to, id);
    return claimView(claimRow(id));
  });

  /** 承認: 控除の判定をここで確定して明細に保存する。登録番号の照会結果が無い明細があれば、経理が照会するまで承認できない。 */
  const approve = (a: Actor, id: number, note?: string) => write(a, () => {
    need(a, 'approver', 'admin');
    const c = claimFor(a, id); if (c.user_id === a.userId) throw new AppError('forbidden', '自分の申請は承認できません');
    const lines = db.prepare('SELECT * FROM claim_lines WHERE claim_id = ?').all(id) as Row[];
    const total = lines.reduce((s, l) => s + l.amount, 0);
    const to = step(claimMachine, c.status, 'approve', { amount: total, role: a.role });
    const unverified = lines.filter((l) => l.invoice_no && !registered(l.invoice_no));
    if (unverified.length) throw new AppError('conflict', '登録番号の照会結果がない明細があります。経理が照会して登録してください', { lineIds: unverified.map((l) => l.id), invoiceNos: [...new Set(unverified.map((l) => l.invoice_no))] });
    for (const l of lines) { const j = judge(l); db.prepare('UPDATE claim_lines SET tax = ?, basis = ?, pct = ?, deductible = ?, reasons = ? WHERE id = ?').run(j.tax, j.basis, j.pct, j.deductible, JSON.stringify(j.reasons), l.id); }
    db.prepare('UPDATE claims SET status = ?, decided_by = ?, decided_at = ?, decision_note = ?, total = ? WHERE id = ?').run(to, a.userId, now().toISOString(), note ?? null, total, id);
    log(a, 'claim.approved', c.number, { total });
    return claimView(claimRow(id));
  });
  const reject = (a: Actor, id: number, reason: string) => write(a, () => {
    need(a, 'approver', 'admin');
    const c = claimFor(a, id); if (c.user_id === a.userId) throw new AppError('forbidden', '自分の申請は差し戻せません');
    const to = step(claimMachine, c.status, 'reject');
    db.prepare('UPDATE claims SET status = ?, decided_by = ?, decided_at = ?, decision_note = ? WHERE id = ?').run(to, a.userId, now().toISOString(), reason, id);
    log(a, 'claim.rejected', c.number, { reason });
    return claimView(claimRow(id));
  });

  const get = (a: Actor, id: number) => claimView(claimFor(a, id));
  const list = (a: Actor, q: { status?: string }) => {
    const where: string[] = []; const args: unknown[] = [];
    if (a.role === 'approver' || isStaff(a)) { where.push("(user_id = ? OR status <> 'draft')"); args.push(a.userId); } else { where.push('user_id = ?'); args.push(a.userId); }
    if (q.status) { where.push('status = ?'); args.push(q.status); }
    return (db.prepare(`SELECT id, number, user_id, title, status, total FROM claims WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 200`).all(...(args as never[])) as Row[]).map((c) => ({ id: c.id, number: c.number, applicant: emailOf(c.user_id), title: c.title, status: c.status, total: (db.prepare('SELECT COALESCE(SUM(amount), 0) AS t FROM claim_lines WHERE claim_id = ?').get(c.id) as Row).t }));
  };

  // ---- 仮払 ----
  const requestAdvance = (a: Actor, i: { amount: number; purpose: string }) => write(a, () => ({ id: Number(db.prepare('INSERT INTO advances (user_id, amount, purpose) VALUES (?, ?, ?)').run(a.userId, i.amount, i.purpose).lastInsertRowid) }));
  const issueAdvance = (a: Actor, id: number) => write(a, () => {
    need(a, 'accounting', 'admin');
    const adv = db.prepare('SELECT * FROM advances WHERE id = ?').get(id) as Row | undefined; if (!adv) throw new AppError('not_found', '仮払が見つかりません');
    const to = (() => { try { return advanceMachine.next(adv.status, 'issue'); } catch (e) { throw new AppError('conflict', (e as Error).message); } })();
    db.prepare('UPDATE advances SET status = ?, issued_on = ? WHERE id = ?').run(to, today(), id);
    return { id, status: to };
  });
  const advances = (a: Actor) => (db.prepare(isStaff(a) ? 'SELECT * FROM advances ORDER BY id DESC' : 'SELECT * FROM advances WHERE user_id = ? ORDER BY id DESC').all(...(isStaff(a) ? [] : [a.userId])) as Row[]).map((r) => ({ id: r.id, applicant: emailOf(r.user_id), amount: r.amount, purpose: r.purpose, status: r.status, issuedOn: r.issued_on }));

  // ---- 登録番号の控え ----
  const setRegistry = (a: Actor, i: { invoiceNo: string; registeredOn: string; revokedOn?: string }) => write(a, () => {
    need(a, 'accounting', 'admin');
    const n = parseInvoiceNumber(i.invoiceNo); if (!n.valid) throw new AppError('invalid', '登録番号は T + 13 桁で指定してください');
    if (i.revokedOn && i.revokedOn <= i.registeredOn) throw new AppError('invalid', '失効日は登録日より後にしてください');
    db.prepare('INSERT INTO invoice_registry (digits, registered_on, revoked_on, checked_at) VALUES (?, ?, ?, ?) ON CONFLICT (digits) DO UPDATE SET registered_on = excluded.registered_on, revoked_on = excluded.revoked_on, checked_at = excluded.checked_at').run(n.digits, i.registeredOn, i.revokedOn ?? null, now().toISOString());
    return { invoiceNo: n.normalized, registeredOn: i.registeredOn, revokedOn: i.revokedOn ?? null };
  });

  // ---- 支払い(冪等) ----
  const pay = (a: Actor, key: string, i: { claimIds: number[]; payDate: string }) => {
    need(a, 'accounting', 'admin');
    if (new Set(i.claimIds).size !== i.claimIds.length) throw new AppError('invalid', '同じ申請が重複しています');
    const fingerprint = sha(JSON.stringify({ ids: [...i.claimIds].sort((x, y) => x - y), d: i.payDate }));
    try {
      return write(a, () => idem.run(`user:${a.userId}`, key, fingerprint, () => {
        const items: { claimId: number; number: string; applicant: string; total: number; advance: number; net: number; refund: boolean }[] = [];
        for (const id of i.claimIds) {
          const c = claimRow(id); const adv = c.advance_id ? (db.prepare('SELECT * FROM advances WHERE id = ?').get(c.advance_id) as Row) : null;
          const to = step(claimMachine, c.status, 'pay');
          db.prepare('UPDATE claims SET status = ? WHERE id = ?').run(to, id);
          if (adv) db.prepare("UPDATE advances SET status = 'settled', settled_claim_id = ? WHERE id = ?").run(id, adv.id);
          items.push({ claimId: id, number: c.number, applicant: emailOf(c.user_id)!, total: c.total, advance: adv?.amount ?? 0, net: c.total - (adv?.amount ?? 0), refund: c.total - (adv?.amount ?? 0) < 0 });
        }
        const total = items.reduce((s, x) => s + x.net, 0);
        const batchId = Number(db.prepare('INSERT INTO payment_batches (pay_date, created_by, created_at, total, detail) VALUES (?, ?, ?, ?, ?)').run(i.payDate, a.userId, now().toISOString(), total, JSON.stringify(items)).lastInsertRowid);
        for (const it of items) db.prepare('UPDATE claims SET paid_batch_id = ? WHERE id = ?').run(batchId, it.claimId);
        log(a, 'payment.created', `batch:${batchId}`, { total, claims: items.map((x) => x.number) });
        return { batchId, payDate: i.payDate, total, items };
      }));
    } catch (e) { if (e instanceof IdempotencyConflictError) throw new AppError('invalid', 'Idempotency-Key を別の内容で使い回しています'); throw e; }
  };
  const paymentCsv = (a: Actor, batchId: number) => {
    need(a, 'accounting', 'admin');
    const b = db.prepare('SELECT * FROM payment_batches WHERE id = ?').get(batchId) as Row | undefined; if (!b) throw new AppError('not_found', '支払いが見つかりません');
    const items = JSON.parse(b.detail) as { number: string; applicant: string; net: number; refund: boolean }[];
    return stringifyCsv([['申請番号', '申請者', '支払額', '区分', '支払日'], ...items.map((x) => [x.number, x.applicant, Math.abs(x.net), x.refund ? '返金(社員から)' : '支払い(社員へ)', b.pay_date])], { bom: true, guardFormulas: true });
  };

  // ---- 仕訳(税抜経理): 承認した日に費用と未払金、支払った日に未払金の消し込み ----
  const journal = (a: Actor, month: string) => {
    need(a, 'accounting', 'admin');
    const rows: (string | number)[][] = [['日付', '伝票', '区分', '科目', '金額', '摘要']];
    const approved = db.prepare("SELECT * FROM claims WHERE decided_at IS NOT NULL AND status IN ('approved', 'paid') ORDER BY decided_at, id").all() as Row[];
    for (const c of approved) {
      const date = toJstDate(new Date(c.decided_at)); if (!date.startsWith(month)) continue;
      const lines = db.prepare('SELECT * FROM claim_lines WHERE claim_id = ?').all(c.id) as Row[];
      const sum = summarizeDeduction(lines.map((l): Judgement => ({ basis: l.basis, rate: l.rate, tax: l.tax, pct: l.pct, deductible: l.deductible, reasons: [], requires: [] })));
      const net = new Map<string, number>(); for (const l of lines) net.set(l.account, (net.get(l.account) ?? 0) + l.amount - l.tax);
      for (const [acct, v] of [...net].sort()) rows.push([date, c.number, '借方', acct, v, c.title]);
      if (sum.deductible) rows.push([date, c.number, '借方', '仮払消費税', sum.deductible, '仕入税額控除']);
      if (sum.nonDeductible) rows.push([date, c.number, '借方', '控除対象外消費税', sum.nonDeductible, '控除できない消費税(費用)']);
      rows.push([date, c.number, '貸方', '未払金', lines.reduce((s, l) => s + l.amount, 0), `${emailOf(c.user_id)} への精算`]);
    }
    for (const b of db.prepare('SELECT * FROM payment_batches ORDER BY id').all() as Row[]) {
      if (!(b.pay_date as string).startsWith(month)) continue;
      for (const it of JSON.parse(b.detail) as { number: string; total: number; advance: number; net: number }[]) {
        rows.push([b.pay_date, it.number, '借方', '未払金', it.total, '精算の支払い']);
        if (it.advance) rows.push([b.pay_date, it.number, '貸方', '仮払金', it.advance, '仮払の精算']);
        rows.push([b.pay_date, it.number, it.net >= 0 ? '貸方' : '借方', '普通預金', Math.abs(it.net), it.net >= 0 ? '振込' : '社員からの返金']);
      }
    }
    return stringifyCsv(rows, { bom: true, guardFormulas: true });
  };

  /** 電子帳簿保存法の検索要件(取引年月日・取引金額・取引先で、範囲指定と条件の組み合わせ)。 */
  const search = (a: Actor, q: { from?: string; to?: string; min?: number; max?: number; vendor?: string }) => {
    const where = ["c.status <> 'draft'"]; const args: unknown[] = [];
    if (!(a.role === 'approver' || isStaff(a))) { where.push('c.user_id = ?'); args.push(a.userId); }
    if (q.from) { where.push('l.date >= ?'); args.push(q.from); } if (q.to) { where.push('l.date <= ?'); args.push(q.to); }
    if (q.min !== undefined) { where.push('l.amount >= ?'); args.push(q.min); } if (q.max !== undefined) { where.push('l.amount <= ?'); args.push(q.max); }
    if (q.vendor) { where.push("instr(lower(l.vendor), lower(?)) > 0"); args.push(q.vendor); }
    return (db.prepare(`SELECT l.id, c.number, l.date, l.vendor, l.amount, l.description, l.receipt_sha256 AS receipt FROM claim_lines l JOIN claims c ON c.id = l.claim_id WHERE ${where.join(' AND ')} ORDER BY l.date, l.id LIMIT 500`).all(...(args as never[])) as Row[]);
  };
  const verifyLedger = (a: Actor) => { need(a, 'accounting', 'admin'); return verifyChain(db, TENANT); };

  return { createClaim, addLine, removeLine, removeClaim, submit, withdraw, revise, approve, reject, get, list, requestAdvance, issueAdvance, advances, setRegistry, pay, paymentCsv, journal, search, verifyLedger, categories: () => Object.entries(CATEGORIES).map(([k, v]) => ({ key: k, label: v.label, account: v.account })), policy: () => POLICY };
}
