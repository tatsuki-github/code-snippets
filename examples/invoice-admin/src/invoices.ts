import type { DatabaseSync } from 'node:sqlite';
import { HttpError, json, readJson, type App } from './lib/httpApp';
import { parseOrThrow, queryObject, v } from './lib/validateInput';
import { summarizeInvoice, type TaxRate } from './lib/jpTax';
import { endOfMonth } from './lib/jpHolidays';
import { stringifyCsv } from './lib/csv';
import { transaction } from './db';

const lineSchema = v.object({ description: v.string({ max: 200 }), quantity: v.number({ int: true, min: 1, max: 100000 }), unitMinor: v.number({ int: true, min: -100_000_000, max: 100_000_000 }), taxRate: v.enum(['10', '8', '0'] as const) });
const createSchema = v.object({ customerId: v.number({ int: true, min: 1 }), lines: v.array(lineSchema, { min: 1, max: 100 }), issuedAt: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }).optional() });
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // 日本時間の日付（UTC だと 0〜9 時発行が前日付け、元日の朝が前年の請求番号になる）
const isRealDate = (d: string) => new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

type InvRow = { id: number; number: string; customer_id: number; customer_name: string; status: string; issued_at: string | null };
type LineRow = { invoice_id: number; description: string; quantity: number; unit_minor: number; tax_rate: number };

/** 支払期日: 発行月の翌月末。休日なら翌営業日へ繰り延べる（月末締め翌月末払い）。 */
export function dueDateOf(issuedAt: string): string {
  const [y, m] = issuedAt.split('-').map(Number) as [number, number];
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  return endOfMonth(ny, nm, 'next', { yearEnd: true }); // 年末年始の銀行休業日（12/29〜1/3）も避ける
}

function load(db: DatabaseSync, where = '', args: (string | number)[] = [], limit = 100, offset = 0) {
  const invs = db.prepare(`SELECT i.id, i.number, i.customer_id, c.name AS customer_name, i.status, i.issued_at FROM invoices i JOIN customers c ON c.id = i.customer_id ${where} ORDER BY i.id DESC LIMIT ? OFFSET ?`).all(...args, limit, offset) as InvRow[];
  if (!invs.length) return [];
  const lines = db.prepare(`SELECT * FROM invoice_lines WHERE invoice_id IN (${invs.map(() => '?').join(',')}) ORDER BY id`).all(...invs.map((i) => i.id)) as LineRow[];
  return invs.map((i) => {
    const ls = lines.filter((l) => l.invoice_id === i.id);
    const s = summarizeInvoice(ls.map((l) => ({ amount: l.quantity * l.unit_minor, rate: l.tax_rate as TaxRate })), { rounding: 'floor' });
    return { id: i.id, number: i.number, customerId: i.customer_id, customerName: i.customer_name, status: i.status, issuedAt: i.issued_at, dueDate: i.issued_at ? dueDateOf(i.issued_at) : null, lines: ls.map((l) => ({ description: l.description, quantity: l.quantity, unitMinor: l.unit_minor, taxRate: l.tax_rate })), byRate: s.byRate, subtotal: s.subtotal, tax: s.tax, total: s.total };
  });
}

export function registerInvoices(app: App, db: DatabaseSync, base = '/api/invoices') {
  app.get(base, (c) => {
    const q = parseOrThrow(v.object({ limit: v.number({ int: true, min: 1, max: 100, coerce: true }).default(50), offset: v.number({ int: true, min: 0, coerce: true }).default(0) }), queryObject(c.url));
    return json({ items: load(db, '', [], q.limit, q.offset), total: (db.prepare('SELECT count(*) AS n FROM invoices').get() as { n: number }).n });
  });

  app.post(base, async (c) => {
    const body = parseOrThrow(createSchema, await readJson(c.req));
    const issuedAt = body.issuedAt ?? today();
    if (!isRealDate(issuedAt)) throw new HttpError(422, '発行日が正しくありません', 'validation_error');
    const id = transaction(db, () => {
      if (!db.prepare('SELECT 1 FROM customers WHERE id = ?').get(body.customerId)) throw new HttpError(422, '顧客が存在しません', 'validation_error');
      const year = issuedAt.slice(0, 4);
      const seq = (db.prepare("SELECT count(*) AS n FROM invoices WHERE number LIKE ?").get(`INV-${year}-%`) as { n: number }).n + 1;
      const number = `INV-${year}-${String(seq).padStart(4, '0')}`;
      const r = db.prepare("INSERT INTO invoices (number, customer_id, status, issued_at) VALUES (?, ?, 'issued', ?)").run(number, body.customerId, issuedAt);
      const ins = db.prepare('INSERT INTO invoice_lines (invoice_id, description, quantity, unit_minor, tax_rate) VALUES (?, ?, ?, ?, ?)');
      for (const l of body.lines) ins.run(Number(r.lastInsertRowid), l.description, l.quantity, l.unitMinor, Number(l.taxRate));
      return Number(r.lastInsertRowid);
    });
    return json(load(db, 'WHERE i.id = ?', [id])[0], { status: 201, headers: { location: `${base}/${id}` } });
  });

  /** 請求一覧の CSV（Excel で開ける UTF-8 BOM 付き）。month=YYYY-MM で発行月を絞り込む。 */
  app.get(`${base}/export.csv`, (c) => {
    const { month } = parseOrThrow(v.object({ month: v.string({ pattern: /^\d{4}-\d{2}$/ }).optional() }), queryObject(c.url));
    const items = load(db, month ? 'WHERE substr(i.issued_at, 1, 7) = ?' : '', month ? [month] : [], 10000, 0);
    const rows: unknown[][] = [['請求番号', '顧客名', '発行日', '支払期日', '小計', '消費税', '合計']];
    for (const i of items) rows.push([i.number, i.customerName, i.issuedAt, i.dueDate, i.subtotal, i.tax, i.total]);
    return new Response(stringifyCsv(rows), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="invoices${month ? '-' + month : ''}.csv"` } });
  });
}
