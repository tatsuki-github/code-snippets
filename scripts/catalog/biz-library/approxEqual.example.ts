import { assertApprox, diffApprox } from './approxEqual';

// 集計 API の応答（行の順番は DB 次第、平均は浮動小数の誤差あり、updatedAt は毎回変わる）
const actual = {
  total: 0.1 + 0.2,
  rows: [
    { store: '渋谷', avg: 1234.5000001, updatedAt: '2026-11-25T10:00:00Z' },
    { store: '新宿', avg: 980.4, updatedAt: '2026-11-25T10:00:01Z' },
  ],
};

assertApprox(
  {
    total: 0.3,
    rows: [
      { store: '新宿', avg: 980.4 },
      { store: '渋谷', avg: 1234.5 },
    ],
  },
  actual,
  {
    unordered: ['$.rows'],
    ignore: ['updatedAt'],
    tolerance: { '$.rows[*].avg': { abs: 0.001 } },
  },
);

// 違いは全部、パスつきで
console.log(diffApprox({ a: 1, list: [1, 2, 3] }, { a: 1.5, list: [1, 2], b: true }));
// [ { path: '$.a', kind: 'value', ... }, { path: '$.list', kind: 'length', ... }, { path: '$.list[2]', kind: 'missing', ... }, { path: '$.b', kind: 'extra', ... } ]
