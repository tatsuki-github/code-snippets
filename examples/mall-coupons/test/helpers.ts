import { baseWorld } from './base';
export { PW, jst } from './base';
/** 月曜 12:00(日本時間) */
export async function world(start = '2026-11-09T12:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['a@x.example.com', 'member'], ['b@x.example.com', 'member']]);
  const admin = w.clients['admin@x.example.com']!; const a = w.clients['a@x.example.com']!; const b = w.clients['b@x.example.com']!;
  const uid = (email: string) => (w.db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number }).id;
  await admin.put(`/api/members/${uid('a@x.example.com')}/segments`, { segments: ['gold'] });
  const coupon = async (code: string, title: string, rule: object, claimRequired = false) => (await admin.post('/api/coupons', { code, title, rule, claimRequired })).body.id as number;
  const items = [{ sku: 'latte', category: 'drink', price: 600, qty: 2 }, { sku: 'set', category: 'food', price: 1000, qty: 1 }]; // 2,200 円
  const order = (c: typeof a, key: string, extra: object = {}) => c.post('/api/orders', { store: 'cafe', items, ...extra }, { 'idempotency-key': key });
  return { ...w, admin, a, b, uid, coupon, items, order };
}
