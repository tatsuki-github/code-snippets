import { readFile } from 'node:fs/promises';
import { checkLighthouseBudget } from './lib/lighthouseBudget';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  return checkLighthouseBudget(input.reports, input.limits);
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exitCode = !result.passes ? 1 : 0;
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
