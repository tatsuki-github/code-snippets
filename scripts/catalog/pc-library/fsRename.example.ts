import { readdir } from 'node:fs/promises';
import { applyPlan, formatPlan } from './fsPlan';
import { planRename, planSort } from './fsRename';

const root = process.argv[2] ?? './photos';
const names = (await readdir(root)).filter((n) => !n.startsWith('.')); // 直下のファイル

// 1) リネーム: 全角英数を半角に、空白を整理し、撮影日（更新日時）と連番を付ける
const rename = planRename(
  names.map((path) => ({ path, mtimeMs: Date.now() })), // 実際には stat の mtimeMs を渡す（fsScan の ScanEntry でよい）
  [{ type: 'normalize', form: 'NFKC' }, { type: 'trim' }, { type: 'sanitize' }, { type: 'date', format: 'YYYYMMDD' }, { type: 'number', pad: 3, position: 'suffix' }, { type: 'ext', lower: true, map: { jpeg: 'jpg' } }],
  { onConflict: 'suffix', tzOffsetMinutes: 540, existing: names },
);
console.log(formatPlan(rename.ops));
await applyPlan(root, rename.ops); // dry-run（既定）。確認してから { dryRun: false } で実行する

// 2) 仕分け: 種類（画像・文書・…）のフォルダに、さらに更新年のフォルダを重ねる
const sort = planSort(
  names.map((path) => ({ path, mtimeMs: Date.now(), size: 0 })),
  [{ by: 'extension' }, { by: 'date', format: 'YYYY' }],
  { onConflict: 'suffix', tzOffsetMinutes: 540 },
);
console.log(`${sort.renames.length} 件を移動、${sort.skipped.length} 件はそのまま`);
