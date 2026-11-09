import type { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { issueNumber } from './lib/documentNumber';
import { appendEvent, verifyChain } from './lib/hashChain';
import { IdempotencyConflictError, sqliteIdempotency } from './lib/sqliteIdempotency';
import { buildInvoice, computeTotals, isValid, parseInvoice, validateInvoice, type Invoice, type Issue, type Line, type Adjustment } from './lib/jpPintInvoice';
import { XmlError } from './lib/xmlLite';
import { parseInvoiceNumber } from './lib/invoiceNumber';
import { toJstDate } from './lib/jpHolidays';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Role = 'sales' | 'accounting' | 'ap' | 'admin';
export type Actor = { userId: number; role: Role };
type Row = Record<string, any>;
const sha = (s: string) => `sha256:${createHash('sha256').update(s, 'utf8').digest('hex')}`;
const TENANT = 'main';

export const outboundMachine = defineMachine<'issued' | 'sent' | 'delivered' | 'failed', 'send' | 'deliver' | 'fail' | 'resend'>({
  initial: 'issued', final: ['delivered'],
  transitions: [{ from: 'issued', event: 'send', to: 'sent' }, { from: 'sent', event: 'deliver', to: 'delivered' }, { from: 'sent', event: 'fail', to: 'failed' }, { from: 'failed', event: 'resend', to: 'sent' }],
});
export const inboundMachine = defineMachine<'received' | 'invalid' | 'accepted' | 'rejected', 'accept' | 'reject'>({
  initial: 'received', final: ['accepted', 'rejected'],
  transitions: [{ from: 'received', event: 'accept', to: 'accepted' }, { from: 'received', event: 'reject', to: 'rejected' }, { from: 'invalid', event: 'reject', to: 'rejected' }],
});

export type InvoiceInput = { issueDate: string; dueDate?: string; period?: { start: string; end: string }; buyer: { name: string; endpoint: { scheme: string; id: string }; taxId?: string; street?: string; city?: string; postalCode?: string }; buyerReference?: string; note?: string; lines: Line[]; adjustments?: Adjustment[]; payment?: Invoice['payment'] };

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const idem = sqliteIdempotency(db, { now: () => now().getTime() });
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const need = (a: Actor, ...roles: Role[]) => { if (!roles.includes(a.role)) throw new AppError('forbidden', 'この操作の権限がありません'); };
  const step = <S extends string, E extends string>(m: { next: (s: S, e: E) => S }, s: S, e: E): S => { try { return m.next(s, e); } catch (x) { if (x instanceof TransitionError) throw new AppError('conflict', x.message); throw x; } };
  const log = (a: Actor, type: string, subject: string, payload: unknown) => appendEvent(db, TENANT, { at: now().toISOString(), actor: `user:${a.userId}`, type, subject, payload });
  const company = () => db.prepare('SELECT * FROM company WHERE id = 1').get() as Row | undefined;

  const setCompany = (a: Actor, i: { name: string; taxId: string; endpoint: { scheme: '0188' | '0221'; id: string }; street?: string; city?: string; postalCode?: string }) => write(a, () => {
    need(a, 'admin');
    const t = parseInvoiceNumber(i.taxId); if (!t.valid) throw new AppError('invalid', '登録番号は T + 13 桁で指定してください');
    if (i.endpoint.scheme === '0188' ? !/^\d{13}$/.test(i.endpoint.id) : i.endpoint.id !== t.normalized) throw new AppError('invalid', '電子アドレスは 0188 なら法人番号 13 桁、0221 なら登録番号と同じ値です');
    db.prepare('INSERT INTO company (id, name, tax_id, endpoint_scheme, endpoint_id, street, city, postal_code) VALUES (1, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, tax_id = excluded.tax_id, endpoint_scheme = excluded.endpoint_scheme, endpoint_id = excluded.endpoint_id, street = excluded.street, city = excluded.city, postal_code = excluded.postal_code')
      .run(i.name, t.normalized, i.endpoint.scheme, i.endpoint.id, i.street ?? null, i.city ?? null, i.postalCode ?? null);
    return { taxId: t.normalized };
  });
  const sellerOf = (): Invoice['seller'] => { const c = company(); if (!c) throw new AppError('conflict', '先に自社の情報(登録番号・電子アドレス)を登録してください'); return { name: c.name, taxId: c.tax_id, endpoint: { scheme: c.endpoint_scheme, id: c.endpoint_id }, ...(c.street ? { street: c.street } : {}), ...(c.city ? { city: c.city } : {}), ...(c.postal_code ? { postalCode: c.postal_code } : {}), country: 'JP' }; };
  const toInvoice = (i: InvoiceInput, number: string): Invoice => ({ number, issueDate: i.issueDate, ...(i.dueDate ? { dueDate: i.dueDate } : {}), currency: 'JPY', period: i.period ?? { start: i.issueDate, end: i.issueDate }, ...(i.buyerReference ? { buyerReference: i.buyerReference } : {}), ...(i.note ? { note: i.note } : {}), seller: sellerOf(), buyer: { ...i.buyer, country: 'JP' }, lines: i.lines, ...(i.adjustments?.length ? { adjustments: i.adjustments } : {}), ...(i.payment ? { payment: i.payment } : {}) });
  const issuesOf = (inv: Invoice): Issue[] => { const { xml } = buildInvoice(inv); return validateInvoice(parseInvoice(xml)); };
  const build = (inv: Invoice) => { try { return buildInvoice(inv); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; } };

  /** 発行前の確認(保存しない): 合計と規則の検査。 */
  const preview = (a: Actor, i: InvoiceInput) => { need(a, 'sales', 'accounting', 'admin'); const inv = toInvoice(i, 'PREVIEW'); build(inv); return { totals: computeTotals(inv), issues: issuesOf(inv) }; };

  /** 請求書の発行: 番号の採番・XML の作成・検査・保存を同じトランザクションで。規則の違反(fatal)があれば発行しない。同じ Idempotency-Key の再送は同じ結果。 */
  const issue = (a: Actor, key: string, i: InvoiceInput) => {
    need(a, 'sales', 'admin');
    if (i.issueDate > toJstDate(now())) throw new AppError('invalid', '未来の発行日は指定できません');
    const fingerprint = sha(JSON.stringify(i));
    try {
      return write(a, () => idem.run(`user:${a.userId}`, key, fingerprint, () => {
        const { number } = issueNumber(db, { prefix: 'INV', period: 'year', width: 5 }, now());
        const inv = toInvoice(i, number); const { xml, totals } = build(inv);
        const issues = validateInvoice(parseInvoice(xml));
        if (!isValid(issues)) throw new AppError('invalid', '規則に合わない請求書は発行できません', { issues });
        const id = Number(db.prepare('INSERT INTO outbound (number, created_by, issue_date, buyer_name, buyer_address, total, tax_total, xml, sha256, issued_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(number, a.userId, i.issueDate, i.buyer.name, `${i.buyer.endpoint.scheme}:${i.buyer.endpoint.id}`, totals.payable, totals.taxTotal, xml, sha(xml), now().toISOString()).lastInsertRowid);
        log(a, 'invoice.issued', number, { total: totals.payable, sha256: sha(xml) });
        return { id, number, total: totals.payable, taxTotal: totals.taxTotal, warnings: issues.filter((x) => x.level === 'warning') };
      }));
    } catch (e) { if (e instanceof IdempotencyConflictError) throw new AppError('invalid', 'Idempotency-Key を別の内容で使い回しています'); throw e; }
  };
  const outRow = (id: number) => { const r = db.prepare('SELECT * FROM outbound WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '請求書が見つかりません'); return r; };
  const outView = (r: Row) => ({ id: r.id, number: r.number, status: r.status, issueDate: r.issue_date, buyer: r.buyer_name, buyerAddress: r.buyer_address, total: r.total, taxTotal: r.tax_total, sha256: r.sha256, messageId: r.message_id, attempts: r.attempts, failure: r.failure, allowed: outboundMachine.allowedEvents(r.status) });
  const getOutbound = (a: Actor, id: number) => { need(a, 'sales', 'accounting', 'ap', 'admin'); return outView(outRow(id)); };
  const listOutbound = (a: Actor, q: { status?: string }) => { need(a, 'sales', 'accounting', 'ap', 'admin'); return (db.prepare(`SELECT * FROM outbound ${q.status ? 'WHERE status = ?' : ''} ORDER BY id DESC LIMIT 200`).all(...(q.status ? [q.status] : [])) as Row[]).map(outView); };
  const outboundXml = (a: Actor, id: number) => { need(a, 'sales', 'accounting', 'ap', 'admin'); return outRow(id).xml as string; };

  /** アクセスポイントとの連携(送信の依頼 → 結果の通知)。ap ロール(連携用のユーザー)だけが呼べる。同じ messageId の再通知は 1 回だけ反映。 */
  const send = (a: Actor, id: number, messageId: string) => write(a, () => {
    need(a, 'ap', 'admin'); const r = outRow(id);
    const to = step(outboundMachine, r.status, r.status === 'failed' ? 'resend' : 'send');
    db.prepare('UPDATE outbound SET status = ?, message_id = ?, sent_at = ?, attempts = attempts + 1, failure = NULL WHERE id = ?').run(to, messageId, now().toISOString(), id);
    log(a, 'invoice.sent', r.number, { messageId });
    return outView(outRow(id));
  });
  const result = (a: Actor, id: number, i: { messageId: string; ok: boolean; reason?: string }) => write(a, () => {
    need(a, 'ap', 'admin'); const r = outRow(id);
    if (r.message_id !== i.messageId) throw new AppError('conflict', '最新の送信の messageId と一致しません');
    if (r.status === 'delivered' && i.ok) return outView(r); // 同じ通知の再送は何もしない
    const to = step(outboundMachine, r.status, i.ok ? 'deliver' : 'fail');
    db.prepare('UPDATE outbound SET status = ?, failure = ? WHERE id = ?').run(to, i.ok ? null : i.reason ?? '不明', id);
    log(a, i.ok ? 'invoice.delivered' : 'invoice.failed', r.number, { messageId: i.messageId, reason: i.reason ?? null });
    return outView(outRow(id));
  });

  // ---- 受信 ----
  const registryCheck = (taxId: string, date: string): string => {
    const t = parseInvoiceNumber(taxId); if (!t.valid) return 'invalid_format';
    const r = db.prepare('SELECT registered_on AS ro, revoked_on AS rv FROM invoice_registry WHERE digits = ?').get(t.digits) as Row | undefined;
    if (!r) return 'unknown'; if (date < r.ro) return 'before_registration'; if (r.rv && date >= r.rv) return 'revoked'; return 'registered';
  };
  const setRegistry = (a: Actor, i: { invoiceNo: string; registeredOn: string; revokedOn?: string }) => write(a, () => {
    need(a, 'accounting', 'admin'); const n = parseInvoiceNumber(i.invoiceNo); if (!n.valid) throw new AppError('invalid', '登録番号は T + 13 桁で指定してください');
    if (i.revokedOn && i.revokedOn <= i.registeredOn) throw new AppError('invalid', '失効日は登録日より後にしてください');
    db.prepare('INSERT INTO invoice_registry (digits, registered_on, revoked_on, checked_at) VALUES (?, ?, ?, ?) ON CONFLICT (digits) DO UPDATE SET registered_on = excluded.registered_on, revoked_on = excluded.revoked_on, checked_at = excluded.checked_at').run(n.digits, i.registeredOn, i.revokedOn ?? null, now().toISOString());
    return { invoiceNo: n.normalized };
  });
  /** 受信: 原本をそのまま保存し(ハッシュ・変更不可)、規則の検査の結果と登録番号の確認を添える。規則違反は 'invalid' として受け付け、経理が差し戻す。同じ原本の再送は同じ結果、同じ番号で別の内容は 409。 */
  const receive = (a: Actor, xml: string) => write(a, () => {
    need(a, 'ap', 'admin');
    let inv: Invoice;
    try { inv = parseInvoice(xml); } catch (e) { if (e instanceof XmlError || e instanceof RangeError) throw new AppError('invalid', `請求書として読めません: ${e.message}`); throw e; }
    const hash = sha(xml); const dup = db.prepare('SELECT id, status FROM inbound WHERE sha256 = ?').get(hash) as Row | undefined;
    if (dup) return { id: dup.id as number, status: dup.status as string, replayed: true };
    const issues = validateInvoice(inv); const taxId = inv.seller.taxId ?? ''; const status = isValid(issues) ? 'received' : 'invalid';
    if (!taxId || !inv.number) throw new AppError('invalid', '売り手の登録番号と請求書番号が必要です', { issues });
    if (db.prepare('SELECT 1 FROM inbound WHERE seller_tax_id = ? AND number = ?').get(taxId, inv.number)) throw new AppError('conflict', '同じ売り手・同じ請求書番号で内容の違う請求書が既にあります(訂正は別の請求書として扱う)');
    const check = registryCheck(taxId, inv.period?.start ?? inv.issueDate);
    const id = Number(db.prepare('INSERT INTO inbound (sha256, seller_tax_id, seller_name, number, issue_date, total, tax_total, status, issues, ref_date, registry_check, xml, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(hash, taxId, inv.seller.name, inv.number, inv.issueDate, Math.round(inv.declared?.payable ?? 0), Math.round(inv.declared?.taxTotal ?? 0), status, JSON.stringify(issues), inv.period?.start ?? inv.issueDate, check, xml, now().toISOString()).lastInsertRowid);
    log(a, 'invoice.received', `${taxId}:${inv.number}`, { sha256: hash, status });
    return { id, status, replayed: false, registryCheck: check, issues };
  });
  const inRow = (id: number) => { const r = db.prepare('SELECT * FROM inbound WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '受信した請求書が見つかりません'); return r; };
  const inView = (r: Row) => ({ id: r.id, status: r.status, sellerTaxId: r.seller_tax_id, seller: r.seller_name, number: r.number, issueDate: r.issue_date, total: r.total, taxTotal: r.tax_total, registryCheck: r.registry_check, issues: JSON.parse(r.issues) as Issue[], sha256: r.sha256, decidedAt: r.decided_at, note: r.note, allowed: inboundMachine.allowedEvents(r.status) });
  const getInbound = (a: Actor, id: number) => { need(a, 'accounting', 'ap', 'admin'); return inView(inRow(id)); };
  const inboundXml = (a: Actor, id: number) => { need(a, 'accounting', 'ap', 'admin'); return inRow(id).xml as string; };
  /** 電子帳簿保存法の検索(取引年月日・取引金額・取引先)。 */
  const searchInbound = (a: Actor, q: { from?: string; to?: string; min?: number; max?: number; seller?: string; status?: string }) => {
    need(a, 'accounting', 'ap', 'admin'); const w: string[] = ['1 = 1']; const args: unknown[] = [];
    if (q.from) { w.push('issue_date >= ?'); args.push(q.from); } if (q.to) { w.push('issue_date <= ?'); args.push(q.to); }
    if (q.min !== undefined) { w.push('total >= ?'); args.push(q.min); } if (q.max !== undefined) { w.push('total <= ?'); args.push(q.max); }
    if (q.seller) { w.push('(instr(lower(seller_name), lower(?)) > 0 OR seller_tax_id = ?)'); args.push(q.seller, q.seller.toUpperCase()); }
    if (q.status) { w.push('status = ?'); args.push(q.status); }
    return (db.prepare(`SELECT * FROM inbound WHERE ${w.join(' AND ')} ORDER BY issue_date, id LIMIT 500`).all(...(args as never[])) as Row[]).map(inView);
  };
  const decide = (a: Actor, id: number, event: 'accept' | 'reject', note?: string) => write(a, () => {
    need(a, 'accounting', 'admin'); const r = inRow(id);
    if (event === 'reject' && !note) throw new AppError('invalid', '差し戻しには理由が必要です');
    if (event === 'accept') { // 受信の後に照会結果が登録されることがあるので、受理の時点で確認し直す
      const check = registryCheck(r.seller_tax_id, r.ref_date); if (check !== r.registry_check) db.prepare('UPDATE inbound SET registry_check = ? WHERE id = ?').run(check, id);
      if (check === 'unknown') throw new AppError('conflict', '売り手の登録番号の照会結果がありません。経理が照会して登録してください');
      if (check !== 'registered') throw new AppError('conflict', `売り手の登録番号の確認が「${check}」です。受理できません(差し戻してください)`);
    }
    const to = step(inboundMachine, r.status, event);
    db.prepare('UPDATE inbound SET status = ?, decided_by = ?, decided_at = ?, note = ? WHERE id = ?').run(to, a.userId, now().toISOString(), note ?? null, id);
    log(a, `invoice.${to}`, `${r.seller_tax_id}:${r.number}`, { note: note ?? null });
    return inView(inRow(id));
  });
  const verifyLedger = (a: Actor) => { need(a, 'accounting', 'admin'); return verifyChain(db, TENANT); };
  return { setCompany, preview, issue, getOutbound, listOutbound, outboundXml, send, result, setRegistry, receive, getInbound, inboundXml, searchInbound, accept: (a: Actor, id: number, note?: string) => decide(a, id, 'accept', note), reject: (a: Actor, id: number, note: string) => decide(a, id, 'reject', note), verifyLedger };
}
