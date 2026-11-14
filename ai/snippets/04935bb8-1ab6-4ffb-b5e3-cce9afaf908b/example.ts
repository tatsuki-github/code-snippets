import { applyPlan, formatPlan } from './fsPlan';
import { planRetention } from './fsRetention';
import { scanAll } from './fsScan';

// backups/ の中の db-2026-01-31.sql.gz のようなファイルを、更新日時で世代管理する
const root = './backups';
const files = await scanAll(root, { include: ['db-*.sql.gz'], exclude: ['.fsplan-trash'] });
const plan = planRetention(
  files.map((f) => ({ path: f.path, time: f.mtimeMs })),
  { keepLast: 3, daily: 7, weekly: 4, monthly: 12, yearly: 3 }, // 直近 3 個 + 7 日分 + 4 週分 + 12 か月分 + 3 年分
  { tzOffsetMinutes: 540 }, // 日本時間で日の区切りを決める
);
for (const k of plan.keep) console.log('残す', k.item.path, k.reasons.join(' / '));
console.log(formatPlan(plan.ops)); // 消すもの（実際はごみ箱へ移る）

await applyPlan(root, plan.ops); // dry-run。確認してから { dryRun: false } で実行
