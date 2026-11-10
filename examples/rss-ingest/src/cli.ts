import { readFile } from 'node:fs/promises';
import { collectRssArticles } from './lib/rssArticles';

const decoder = new TextDecoder('utf-8', { fatal: true });
const readUtf8 = async (path: string) => decoder.decode(await readFile(path));

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 1) throw new Error('使い方: npm start -- a.xml b.xml ...');
  const sources = await Promise.all(args.map(async (path) => ({ id: path, xml: await readUtf8(path) })));
  const result = collectRssArticles(sources);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
