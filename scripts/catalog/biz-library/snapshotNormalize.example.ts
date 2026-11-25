import { normalizeSnapshot } from './snapshotNormalize';

const order = {
  id: '0190f3a8-5c2e-7a11-9b3e-2f6d8c1a4e70',
  customerId: '6f1c2a90-1b2c-4d3e-8f40-123456789abc',
  createdAt: new Date(),
  items: [{ sku: 'A-1', price: 0.1 + 0.2 }],
  links: {
    self: 'http://localhost:53117/orders/0190f3a8-5c2e-7a11-9b3e-2f6d8c1a4e70',
  },
  token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJlLXZhbHVl',
};

console.log(normalizeSnapshot(order));
// {
//   "createdAt": "<DATE-1>",
//   "customerId": "<UUID-1>",          ← 番号はキーを並べ替えた後に出てきた順
//   "id": "<UUID-2>",
//   "items": [{ "price": 0.3, "sku": "A-1" }],
//   "links": { "self": "http://localhost:<PORT-1>/orders/<UUID-2>" },   ← 同じ ID は同じ名前
//   "token": "<JWT-1>"
// }

// vitest: expect(normalizeSnapshot(res.body)).toMatchSnapshot();
// 採番される連番などは maskKeys で: normalizeSnapshot(rows, { maskKeys: ['seq', /Id$/] })
