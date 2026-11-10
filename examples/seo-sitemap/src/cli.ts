import { readFile } from 'node:fs/promises';
import { writeSitemapXml } from './lib/sitemapXml';

const decoder = new TextDecoder('utf-8', { fatal: true });
const readUtf8 = async (path: string) => decoder.decode(await readFile(path));

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1) throw new Error('使い方: npm start -- pages.json');
  const input = JSON.parse(await readUtf8(args[0]));
  const result = writeSitemapXml(input.origin, input.pages);
  process.stdout.write(result);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
