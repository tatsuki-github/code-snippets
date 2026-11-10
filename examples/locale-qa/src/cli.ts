import { readFile } from 'node:fs/promises';
import { auditLocale } from './lib/localeAudit';

const decoder = new TextDecoder('utf-8', { fatal: true });
const readUtf8 = async (path: string) => decoder.decode(await readFile(path));

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 2) throw new Error('使い方: npm start -- en.json el.json');
  const [source, translation] = await Promise.all(args.map(async (path) => JSON.parse(await readUtf8(path))));
  const result = auditLocale(source, translation);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exitCode = result.length > 0 ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
