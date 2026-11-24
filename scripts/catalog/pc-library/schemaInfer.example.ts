import { inferSchema, toJsonSchema, toTypeScript } from './schemaInfer';

// 仕様書の無い外部 API の応答を何件か集めて、型を推定する
const responses = [
  { id: 'c3f1a2b4-1111-4a2b-9c3d-000000000001', status: 'paid', total: 1200, createdAt: '2026-11-01T09:00:00+09:00', customer: { name: '山田', email: 'a@example.com' }, items: [{ sku: 'A', qty: 1 }] },
  { id: 'c3f1a2b4-1111-4a2b-9c3d-000000000002', status: 'pending', total: 980.5, createdAt: '2026-11-02T10:30:00+09:00', customer: { name: '鈴木', email: null }, items: [] , note: '至急' },
];

const inferred = inferSchema(responses, { enumMinSamples: 2 });
console.log(toTypeScript(inferred, 'Order'));
// export type Order = {
//   createdAt: string;
//   customer: { email: null | string; name: string; };
//   ...
//   note?: string;          ← 一部のサンプルにしか無い項目は省略可能
//   status: "paid" | "pending";
//   total: number;
// };
console.log(JSON.stringify(toJsonSchema(inferred, 'Order'), null, 2));
