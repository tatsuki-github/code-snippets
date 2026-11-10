import { readFile } from 'node:fs/promises';
import { buildGs1ProductLink, toGtin14 } from './lib/gs1ProductLink';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  return { gtin14: toGtin14(input.product.gtin), url: buildGs1ProductLink(input.origin, input.product) };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
