import { readFile } from 'node:fs/promises';
import { verifyRestoredFiles } from './lib/restoreDigest';

const decoder = new TextDecoder('utf-8', { fatal: true });
const readUtf8 = async (path: string) => decoder.decode(await readFile(path));

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1) throw new Error('使い方: npm start -- restore.json');
  const input = JSON.parse(await readUtf8(args[0]));
  if (!Array.isArray(input.files)) throw new TypeError('復元ファイルの配列が必要です');
  const files = input.files.map((file: { path: string; base64: unknown }) => {
    if (typeof file?.base64 !== 'string') throw new TypeError('ファイル内容は Base64 が必要です');
    const bytes = Buffer.from(file.base64, 'base64');
    if (bytes.toString('base64') !== file.base64) throw new TypeError('不正な Base64 です');
    return { path: file.path, bytes };
  });
  const result = verifyRestoredFiles(input.manifest, files);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exitCode = !result.ok ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
