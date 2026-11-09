import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T09:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['sup@x.example.com', 'support']]);
  const admin = w.clients['admin@x.example.com']!; const sup = w.clients['sup@x.example.com']!;
  const serum = (await admin.post('/api/products', { name: '美容液', priceExcl: 3000 })).body.id as number;
  const lotion = (await admin.post('/api/products', { name: '化粧水', priceExcl: 2000 })).body.id as number;
  const customer = (await sup.post('/api/customers', { name: '山田花子' })).body.id as number;
  /** 毎月 20 日。美容液 1 + 化粧水 2(税抜 7,000 円) */
  const subscribe = async (extra: object = {}) => (await sup.post('/api/subscriptions', { customerId: customer, anchor: '2026-11-20', every: 1, unit: 'month', items: [{ productId: serum, qty: 1 }, { productId: lotion, qty: 2 }], ...extra })).body.id as number;
  const confirm = (date: string) => admin.post('/api/jobs/confirm-orders', { date });
  return { ...w, admin, sup, serum, lotion, customer, subscribe, confirm };
}
