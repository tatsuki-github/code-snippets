import { baseWorld } from './base';
import { buildInvoice, type Invoice } from '../src/lib/jpPintInvoice';
export { PW, jst } from './base';
export const OUR = 'T1000000000001'; export const THEIR = 'T7000012050002';
export const enc = (s: string) => new TextEncoder().encode(s);
export const input = (extra: object = {}) => ({
  issueDate: '2026-11-09', dueDate: '2026-12-25', period: { start: '2026-10-01', end: '2026-10-31' },
  buyer: { name: '買い手商事株式会社', endpoint: { scheme: '0221', id: 'T7000012050002' }, taxId: 'T7000012050002' },
  lines: [{ id: '1', name: '保守作業', quantity: 10, unit: 'HUR', unitPrice: 8000, category: 'S', rate: 10 }, { id: '2', name: '弁当', quantity: 20, unit: 'C62', unitPrice: 500, category: 'S', rate: 8 }], ...extra,
});
/** 取引先から届く請求書(売り手は THEIR)。 */
export const theirs = (extra: Partial<Invoice> = {}): Invoice => ({
  number: 'A-001', issueDate: '2026-11-05', currency: 'JPY', period: { start: '2026-10-01', end: '2026-10-31' },
  seller: { name: '取引先株式会社', endpoint: { scheme: '0221', id: THEIR }, taxId: THEIR }, buyer: { name: '自社', taxId: OUR },
  lines: [{ id: '1', name: '部材', quantity: 10, unit: 'C62', unitPrice: 1000, category: 'S', rate: 10 }], ...extra,
});
export const xmlOf = (i: Invoice) => buildInvoice(i).xml;
export async function world(start = '2026-11-09T10:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['s@x.example.com', 'sales'], ['ac@x.example.com', 'accounting'], ['ap@x.example.com', 'ap']]);
  const c = w.clients; const admin = c['admin@x.example.com']!, sales = c['s@x.example.com']!, ac = c['ac@x.example.com']!, ap = c['ap@x.example.com']!;
  const setup = () => admin.put('/api/company', { name: '株式会社自社', taxId: OUR, endpoint: { scheme: '0221', id: OUR }, street: '千代田 1-1', city: '千代田区', postalCode: '100-0001' });
  let n = 0;
  const issue = async (extra: object = {}, key = `k${++n}`) => sales.post('/api/invoices', input(extra), { 'idempotency-key': key });
  const receive = (xml: string) => ap.post('/api/received', enc(xml), { 'content-type': 'application/xml' });
  return { ...w, admin, sales, ac, ap, setup, issue, receive };
}
