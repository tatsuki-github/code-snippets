import { readFile } from 'node:fs/promises';
import { prepareBlindLlmReview } from './lib/llmBlindReview';

export async function run(s: { pair: Parameters<typeof prepareBlindLlmReview>[2] }) {
  const result = await prepareBlindLlmReview('judge-1', 'case-1', s.pair, 'fixture-review-salt');
  return result.review;
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
