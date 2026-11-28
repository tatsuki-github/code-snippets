/**
 * 使用例: scripts/check-messages.ts（messages/ の *.json を突き合わせ、食い違いがあれば終了コード 1）。
 *   package.json: "i18n:check": "tsx scripts/check-messages.ts"、厳しくするなら "tsx scripts/check-messages.ts --strict"
 *   GitHub Actions: - run: npm run i18n:check
 */
import { readFile, readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { checkMessages, formatIssues, shouldFail } from './messageKeysCheck';

const dir = process.env.MESSAGES_DIR ?? 'messages';
const strict = process.argv.includes('--strict');

const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
const catalogs: Record<string, unknown> = {};
for (const f of files) {
  try {
    catalogs[basename(f, '.json')] = JSON.parse(await readFile(join(dir, f), 'utf8'));
  } catch (e) {
    console.error(`✖ ${f} を JSON として読めません: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}

const issues = checkMessages(catalogs, {
  baseLocale: 'ja', // 原文の言語
  ignore: ['Legal.'], // 例: 訳さない約款の名前空間
});
console.log(formatIssues(issues));
if (shouldFail(issues, strict)) process.exit(1);
