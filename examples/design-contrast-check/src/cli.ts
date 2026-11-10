import { readFile } from 'node:fs/promises';
import { checkTextContrast } from './lib/wcagTextContrast';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  if (!Array.isArray(input) || input.length === 0) throw new TypeError('色と文字サイズの組が必要です');
  return input.map((pair) => {
    const result = checkTextContrast(pair);
    return { ...result, ratio: Number(result.ratio.toFixed(3)) };
  });
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exitCode = result.some((pair) => !pair.passes) ? 1 : 0;
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
