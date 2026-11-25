import { execFileSync } from 'node:child_process';
import { redactSecrets, scanDiff } from './secretScan';

// 1. ログ・エラー報告に出す前に伏せる
const err = 'fetch failed: https://app:hunter2-Prod-9x@db.internal:5432/app (Authorization: Bearer abc.def.ghi)';
const { text } = await redactSecrets(err);
console.error(text); // fetch failed: https://app:[url-password:伏せ字]@db.internal:5432/app ...

// 2. CI: プルリクエストで追加した行に秘密が入っていたら止める
const diff = execFileSync('git', ['diff', '-U0', 'origin/main...HEAD'], { encoding: 'utf8' });
const found = await scanDiff(diff, {
  allowFingerprints: ['3f9a0c1e2b4d6f8a'], // テスト用のダミーキー（指紋の先頭 16 文字）。値そのものは書かない
});
for (const f of found) console.log(`::error file=${f.file},line=${f.newLine}::${f.title}（${f.preview}）。鍵を無効化してから履歴を消す`);
if (found.length) process.exit(1);
