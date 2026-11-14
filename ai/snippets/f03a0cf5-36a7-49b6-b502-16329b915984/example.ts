import { applyPlan, formatPlan, PlanError, readJournal, undo, type FsOp } from './fsPlan';

const root = process.argv[2] ?? './work';
const ops: FsOp[] = [
  { op: 'mkdir', to: '整理済み/2026' },
  { op: 'move', from: '請求書 (1).pdf', to: '整理済み/2026/請求書.pdf' },
  { op: 'copy', from: '設定.json', to: 'backup/設定.json' },
  { op: 'delete', from: 'old/不要.tmp' }, // ごみ箱（.fsplan-trash）へ移す。完全には消さない
];

// 1) dry-run（既定）: 何も変更せず、実行内容を確認する
try {
  const preview = await applyPlan(root, ops);
  console.log(formatPlan(ops));
  console.log(`${preview.total} 件（dry-run）`);
} catch (e) {
  if (e instanceof PlanError) console.error(e.problems); // 上書き・範囲外・存在しない元など、実行前に分かった問題
  throw e;
}

// 2) 内容を確認したら、dryRun: false を明示して実行する（1 件ごとに日記へ追記する）
const done = await applyPlan(root, ops, { dryRun: false, journalPath: `${root}/.journal.jsonl` });
if (done.failed) console.error(`#${done.failed.index + 1} で止まりました: ${done.failed.error}`);

// 3) 取り消す（日記を逆順にたどって元に戻す。ごみ箱の中身も戻る）
const result = await undo(root, await readJournal(`${root}/.journal.jsonl`));
console.log(`${result.undone} 件を戻しました`, result.failed);
