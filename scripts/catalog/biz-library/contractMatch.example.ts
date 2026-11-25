import { assertContract, eachLike, integer, iso8601, like, nullable, oneOf, reify, uuid, verifyProvider, type Interaction } from './contractMatch';

// 利用者（画面）側が必要とする注文 API の形
const orderContract = {
  id: uuid(),
  status: oneOf('pending', 'paid', 'shipped'),
  total: integer(12000),
  placedAt: iso8601(),
  note: nullable(like('置き配希望')),
  items: eachLike({ sku: like('A-1'), qty: integer(2) }),
};

// 1. 利用者側のテスト: 契約から作った例をモック応答に使う（例と契約がずれない）
const mockBody = reify(orderContract);
console.log(mockBody); // { id: '00000000-...', status: 'pending', total: 12000, ..., items: [{ sku: 'A-1', qty: 2 }] }

// 2. 提供（API）側のテスト: 同じ契約を本物の応答に当てる
assertContract(orderContract, {
  id: '0190f3a8-5c2e-7a11-9b3e-2f6d8c1a4e70',
  status: 'paid',
  total: 3980,
  placedAt: '2026-04-01T10:00:00+09:00',
  note: null,
  items: [{ sku: 'B-9', qty: 1, name: '追加の項目は互換なので合格' }],
});

// 3. やり取りをまとめて再生
const interactions: Interaction[] = [
  {
    description: '注文の取得',
    request: { method: 'GET', path: '/orders/1' },
    response: {
      status: 200,
      headers: { 'content-type': 'application/json' },
      body: orderContract,
    },
  },
];
const results = await verifyProvider(interactions, async (req) => {
  const res = await fetch(`http://localhost:3000${req.path}`, {
    method: req.method,
  });
  return {
    status: res.status,
    headers: Object.fromEntries(res.headers),
    body: await res.json(),
  };
});
console.log(results.filter((r) => !r.ok));
