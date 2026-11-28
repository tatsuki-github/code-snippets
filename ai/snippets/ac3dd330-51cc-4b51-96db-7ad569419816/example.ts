import { decliningBalance, straightLine } from './depreciation';

// 取得価額 100 万円・耐用年数 5 年（PC・サーバーなど）
console.log(straightLine({ cost: 1_000_000, usefulLife: 5 }).map((r) => r.depreciation));
// [200000, 200000, 200000, 200000, 199999]（最終年は備忘価額 1 円を残す）

// 200% 定率法: 保証率は国税庁の「減価償却資産の償却率表」で耐用年数 5 年 → 0.108
const rows = decliningBalance({ cost: 1_000_000, usefulLife: 5, guaranteeRate: 0.108 });
console.log(rows.map((r) => `${r.year}年目 ${r.depreciation} (${r.method})`));
// 400000 / 240000 / 144000 / 108000(改定) / 107999 → 合計 999,999（備忘価額 1 円）
