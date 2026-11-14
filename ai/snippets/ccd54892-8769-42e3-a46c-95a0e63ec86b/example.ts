import { applyPlan, formatPlan } from './fsPlan';
import { findDuplicates, planDedupe } from './fsDuplicates';
import { humanSize, scanAll } from './fsScan';

const root = process.argv[2] ?? './photos';
const entries = await scanAll(root, { exclude: ['.fsplan-trash', '.git'] });
const groups = await findDuplicates(entries, { minSize: 1024, verify: true, onSkip: (e, why) => console.warn(`外しました: ${e.path} (${why})`) });
console.log(`${groups.length} グループ`);

// 「backup/ の外のものを残す。なければ一番古いもの」。必ず各グループで 1 つ残る
const plan = planDedupe(groups, { keep: { preferUnder: ['original'], then: 'oldest' } });
console.log(formatPlan(plan.ops), `\n${humanSize(plan.savedBytes)} 減ります`);

await applyPlan(root, plan.ops); // dry-run。確認してから { dryRun: false, journalPath } で実行（削除はごみ箱へ移るので、undo で戻せる）
