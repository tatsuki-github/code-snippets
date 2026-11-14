import { applyPlan, formatPlan } from './fsPlan';
import { changedByHash, diffTrees, planSync } from './fsSync';
import { fileHash } from './fsDuplicates';
import { humanSize, scanAll } from './fsScan';

const [srcRoot, dstRoot] = ['/data/photos', '/backup/photos'];
const exclude = ['.fsplan-trash', '.git', '*.tmp'];
const [src, dst] = await Promise.all([scanAll(srcRoot, { exclude }), scanAll(dstRoot, { exclude })]);

let diff = diffTrees(src, dst); // 追加・変更・先にだけあるもの
diff = await changedByHash(diff, fileHash); // 更新日時だけが違うものは、中身が同じなら「変更なし」にする（任意）
console.log(`追加 ${diff.added.length} / 変更 ${diff.changed.length} / 先にだけ ${diff.removed.length} / 同じ ${diff.same}`);

// 'update': 追加と更新だけ（先にだけあるものは触らない）。'mirror': 先にだけあるものも消して完全にそろえる（ごみ箱へ）
const plan = planSync(diff, { mode: 'update', srcRoot });
console.log(formatPlan(plan.ops), `\n${humanSize(plan.bytes)} をコピーします`);

// コピー先を起点にして実行する。dry-run で確認してから dryRun: false。更新で置き換わる先のファイルはごみ箱に残るので undo で戻せる
await applyPlan(dstRoot, plan.ops, { sourceRoots: [srcRoot] });
