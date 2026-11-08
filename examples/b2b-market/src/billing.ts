import type { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { summarizeInvoice, type TaxRate } from './lib/jpTax';
import { divideRound } from './lib/money';
import { issueNumber } from './lib/documentNumber';
import { parseCsv } from './lib/csv';
import { parseJpAmount } from './lib/money';
import { normalizePayerName } from './lib/kana';
import { transaction, withActor } from './lib/sqliteDb';
import { MarketError } from './orders';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** 締め月 + n か月後の支払日。day=0 は月末、29 以上は月末に丸める。例: ('2026-10', 1, 0) → 2026-11-30 */
export function dueDate(month: string, monthsAfter: number, day: number): string {
  if (!MONTH.test(month)) throw new RangeError('month must be YYYY-MM');
  const [y0, m0] = month.split('-').map(Number) as [number, number];
  const idx = y0 * 12 + (m0 - 1) + monthsAfter;
  const y = Math.floor(idx / 12), m = (idx % 12) + 1;
  return `${y}-${pad(m)}-${pad(day === 0 ? lastDay(y, m) : Math.min(day, lastDay(y, m)))}`;
}
/** JST の月初 00:00 〜 翌月初 00:00 を UTC の ISO 文字列で返す(納品日時の締め判定用)。 */
function jstMonthRange(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const start = new Date(Date.UTC(y, m - 1, 1) - 9 * 3600_000), end = new Date(Date.UTC(y, m, 1) - 9 * 3600_000);
  return [start.toISOString(), end.toISOString()];
}

export type BankRow = { row: number; date: string; payer: string; amount: number };
export type Unmatched = { row: number; reason: 'unknown_payer' | 'ambiguous_payer' | 'no_open_invoice' | 'amount_mismatch' | 'over_payment' | 'duplicate' | 'bad_row'; payer: string; amount: number | null; detail?: string };

export function createBilling(db: DatabaseSync, now: () => Date = () => new Date()) {
  /** 月次の締め: 納品済み(その月 JST)で未請求の注文を、小売店ごとに 1 枚の請求書へまとめる。同じ月を何度実行しても二重に請求しない。 */
  function closeMonth(actorId: number, month: string) {
    if (!MONTH.test(month)) throw new MarketError('invalid', 'month は YYYY-MM で指定してください');
    if (jstMonthRange(month)[1] > now().toISOString()) throw new MarketError('invalid', 'その月はまだ終わっていないため締められません');
    const [from, to] = jstMonthRange(month);
    const operatorReg = (db.prepare("SELECT invoice_reg_no AS r FROM organizations WHERE kind = 'operator' LIMIT 1").get() as { r: string | null } | undefined)?.r ?? null;
    return withActor(db, `user:${actorId}`, () => transaction(db, () => {
      const retailers = db.prepare(`SELECT DISTINCT o.retailer_id AS id, r.pay_months_after AS ma, r.pay_day AS pd FROM orders o JOIN organizations r ON r.id = o.retailer_id
        WHERE o.status = 'delivered' AND o.invoice_id IS NULL AND o.delivered_at >= ? AND o.delivered_at < ? ORDER BY o.retailer_id`).all(from, to) as { id: string; ma: number; pd: number }[];
      const issued: { id: string; number: string; retailerId: string; total: number }[] = [];
      for (const r of retailers) {
        const orders = db.prepare("SELECT id FROM orders WHERE retailer_id = ? AND status = 'delivered' AND invoice_id IS NULL AND delivered_at >= ? AND delivered_at < ?").all(r.id, from, to) as { id: string }[];
        const lines = db.prepare(`SELECT amount, tax_rate AS rate FROM order_lines WHERE order_id IN (${orders.map(() => '?').join(',')})`).all(...orders.map((o) => o.id)) as { amount: number; rate: TaxRate }[];
        // インボイス制度: 消費税は請求書 1 枚につき税率ごとに 1 回だけ端数処理する(注文ごとの税額を足し合わせない)
        const sum = summarizeInvoice(lines);
        const id = crypto.randomUUID();
        const { number } = issueNumber(db, { prefix: 'INV', period: 'month' }, now());
        db.prepare('INSERT INTO invoices (id, number, retailer_id, month, issued_on, due_on, subtotal, tax, total, by_rate, registration_no) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(id, number, r.id, month, now().toISOString().slice(0, 10), dueDate(month, r.ma, r.pd), sum.subtotal, sum.tax, sum.total, JSON.stringify(sum.byRate), operatorReg);
        db.prepare(`UPDATE orders SET invoice_id = ? WHERE id IN (${orders.map(() => '?').join(',')})`).run(id, ...orders.map((o) => o.id));
        issued.push({ id, number, retailerId: r.id, total: sum.total });
      }
      return { month, issued };
    }));
  }

  type InvRow = { id: string; total: number; paid: number; due_on: string; retailer_id: string };
  /** 入金の記録。請求額を超える入金・二重の取り込みは拒否する。全額に達したら paid。 */
  function applyPayment(invoiceId: string, amount: number, receivedOn: string, source: 'bank_csv' | 'manual', bankRef: string | null): 'applied' | 'duplicate' {
    const inv = db.prepare('SELECT id, total, paid FROM invoices WHERE id = ?').get(invoiceId) as Pick<InvRow, 'id' | 'total' | 'paid'> | undefined;
    if (!inv) throw new MarketError('not_found', '請求書が見つかりません');
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new MarketError('invalid', '入金額は 1 円以上の整数です');
    if (inv.paid + amount > inv.total) throw new MarketError('conflict', `入金額が請求の残高を超えています(残高 ${inv.total - inv.paid} 円)`);
    if (bankRef && db.prepare('SELECT 1 FROM payments WHERE bank_ref = ?').get(bankRef)) return 'duplicate';
    db.prepare('INSERT INTO payments (invoice_id, amount, received_on, source, bank_ref) VALUES (?, ?, ?, ?, ?)').run(invoiceId, amount, receivedOn, source, bankRef);
    db.prepare("UPDATE invoices SET paid = paid + ?, status = CASE WHEN paid + ? = total THEN 'paid' ELSE 'issued' END WHERE id = ?").run(amount, amount, invoiceId);
    return 'applied';
  }
  const recordManual = (actorId: number, invoiceId: string, amount: number, receivedOn: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn)) throw new MarketError('invalid', '入金日は YYYY-MM-DD で指定してください');
    return withActor(db, `user:${actorId}`, () => transaction(db, () => applyPayment(invoiceId, amount, receivedOn, 'manual', null)));
  };

  /**
   * 銀行の入金明細(CSV: 日付,振込人名義,金額)から自動で消し込む。確実に一致するものだけを消し込み、それ以外は理由つきで人に回す:
   * 名義が未登録/複数の小売店に該当・未入金の請求が無い・金額が請求残高と一致しない(分割・まとめ払い)・請求を超える入金。
   */
  function reconcile(actorId: number, csv: string) {
    let rows: string[][];
    try {
      rows = parseCsv(csv, { maxRows: 5000 });
    } catch (e) {
      throw new MarketError('invalid', `CSV を読み取れません: ${(e as Error).message}`);
    }
    const header = rows[0]?.map((h) => h.trim());
    if (!header || header.join(',') !== '日付,振込人名義,金額') throw new MarketError('invalid', '1 行目は「日付,振込人名義,金額」にしてください');
    const matched: { row: number; invoiceId: string; amount: number }[] = [];
    const unmatched: Unmatched[] = [];
    const seen = new Map<string, number>();
    withActor(db, `user:${actorId}`, () => transaction(db, () => {
      rows.slice(1).forEach((cells, i) => {
        const row = i + 2;
        const [date = '', payer = '', rawAmount = ''] = cells.map((c) => c.trim());
        let amount: number;
        try { amount = parseJpAmount(rawAmount); } catch { return void unmatched.push({ row, reason: 'bad_row', payer, amount: null, detail: '金額を読み取れません' }); }
        const d = date.replace(/\//g, '-');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || amount <= 0) return void unmatched.push({ row, reason: 'bad_row', payer, amount, detail: '日付または金額が正しくありません' });
        const key = normalizePayerName(payer);
        const cands = key ? (db.prepare('SELECT id FROM organizations WHERE payer_key = ? AND kind = ?').all(key, 'retailer') as { id: string }[]) : [];
        if (cands.length === 0) return void unmatched.push({ row, reason: 'unknown_payer', payer, amount });
        if (cands.length > 1) return void unmatched.push({ row, reason: 'ambiguous_payer', payer, amount }); // 先頭を選ばない
        const open = db.prepare("SELECT id, total, paid FROM invoices WHERE retailer_id = ? AND status <> 'paid' ORDER BY due_on, number").all(cands[0]!.id) as InvRow[];
        if (open.length === 0) return void unmatched.push({ row, reason: 'no_open_invoice', payer, amount });
        const exact = open.find((v) => v.total - v.paid === amount);
        if (!exact) return void unmatched.push({ row, reason: amount > Math.max(...open.map((v) => v.total - v.paid)) ? 'over_payment' : 'amount_mismatch', payer, amount });
        // 同じ内容の行が同じ CSV に複数あれば別の入金として扱い(連番付き)、同じ CSV を再度取り込んだときは二重にしない
        const base = `${d}|${key}|${amount}`;
        const n = (seen.get(base) ?? 0) + 1;
        seen.set(base, n);
        const ref = createHash('sha256').update(`${base}|${n}`).digest('hex');
        if (applyPayment(exact.id, amount, d, 'bank_csv', ref) === 'duplicate') unmatched.push({ row, reason: 'duplicate', payer, amount });
        else matched.push({ row, invoiceId: exact.id, amount });
      });
    }));
    return { matched, unmatched };
  }

  /** ブランドへの月次の支払い: 納品済みの売上(税込)から手数料(売上の税抜額 × 料率)と手数料の消費税を引く。二重に支払わない。 */
  function closePayouts(actorId: number, month: string) {
    if (!MONTH.test(month)) throw new MarketError('invalid', 'month は YYYY-MM で指定してください');
    if (jstMonthRange(month)[1] > now().toISOString()) throw new MarketError('invalid', 'その月はまだ終わっていないため締められません');
    const [from, to] = jstMonthRange(month);
    return withActor(db, `user:${actorId}`, () => transaction(db, () => {
      const brands = db.prepare(`SELECT DISTINCT o.brand_id AS id, b.commission_bp AS bp FROM orders o JOIN organizations b ON b.id = o.brand_id
        WHERE o.status = 'delivered' AND o.payout_id IS NULL AND o.delivered_at >= ? AND o.delivered_at < ? ORDER BY o.brand_id`).all(from, to) as { id: string; bp: number }[];
      const out: { id: string; brandId: string; gross: number; fee: number; feeTax: number; net: number; payOn: string }[] = [];
      for (const b of brands) {
        const t = db.prepare("SELECT COALESCE(SUM(subtotal), 0) AS subtotal, COALESCE(SUM(total), 0) AS total FROM orders WHERE brand_id = ? AND status = 'delivered' AND payout_id IS NULL AND delivered_at >= ? AND delivered_at < ?").get(b.id, from, to) as { subtotal: number; total: number };
        const fee = divideRound(t.subtotal * b.bp, 10_000, 'floor');
        const feeTax = divideRound(fee * 10, 100, 'floor');
        const net = t.total - fee - feeTax;
        const id = crypto.randomUUID();
        const payOn = dueDate(month, 1, 0);
        db.prepare('INSERT INTO payouts (id, brand_id, month, pay_on, gross, fee, fee_tax, net) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, b.id, month, payOn, t.total, fee, feeTax, net);
        db.prepare("UPDATE orders SET payout_id = ? WHERE brand_id = ? AND status = 'delivered' AND payout_id IS NULL AND delivered_at >= ? AND delivered_at < ?").run(id, b.id, from, to);
        out.push({ id, brandId: b.id, gross: t.total, fee, feeTax, net, payOn });
      }
      return { month, payouts: out };
    }));
  }

  const listInvoices = (retailerId: string | null) =>
    db.prepare(`SELECT id, number, retailer_id AS retailerId, month, issued_on AS issuedOn, due_on AS dueOn, subtotal, tax, total, paid, status FROM invoices ${retailerId ? 'WHERE retailer_id = ?' : ''} ORDER BY month DESC, number DESC`).all(...(retailerId ? [retailerId] : []));
  function invoice(id: string, retailerId: string | null) {
    const r = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id) as (Record<string, unknown> & { retailer_id: string; by_rate: string }) | undefined;
    if (!r || (retailerId && r.retailer_id !== retailerId)) throw new MarketError('not_found', '請求書が見つかりません');
    const orders = db.prepare('SELECT number, total, delivered_at AS deliveredAt FROM orders WHERE invoice_id = ? ORDER BY number').all(id);
    const payments = db.prepare('SELECT amount, received_on AS receivedOn, source FROM payments WHERE invoice_id = ? ORDER BY id').all(id);
    return { id: r.id, number: r.number, month: r.month, issuedOn: r.issued_on, dueOn: r.due_on, subtotal: r.subtotal, tax: r.tax, total: r.total, paid: r.paid, status: r.status, registrationNo: r.registration_no, byRate: JSON.parse(r.by_rate), orders, payments };
  }
  const listPayouts = (brandId: string | null) =>
    db.prepare(`SELECT id, brand_id AS brandId, month, pay_on AS payOn, gross, fee, fee_tax AS feeTax, net FROM payouts ${brandId ? 'WHERE brand_id = ?' : ''} ORDER BY month DESC`).all(...(brandId ? [brandId] : []));

  return { closeMonth, closePayouts, reconcile, recordManual, listInvoices, invoice, listPayouts };
}
export type Billing = ReturnType<typeof createBilling>;
