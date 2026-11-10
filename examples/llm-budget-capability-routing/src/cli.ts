import { readFile } from 'node:fs/promises';
import { selectLlmBudgetRoute } from './lib/llmBudgetRoute';

export function run(s: { models: Parameters<typeof selectLlmBudgetRoute>[0]; request: Parameters<typeof selectLlmBudgetRoute>[1] }) {
  return selectLlmBudgetRoute(s.models, s.request);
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
