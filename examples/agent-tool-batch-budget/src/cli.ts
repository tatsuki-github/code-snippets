import { readFile } from 'node:fs/promises';
import { planAgentToolBatch } from './lib/agentToolBatchBudget';

export function run(s: { calls: Parameters<typeof planAgentToolBatch>[0]; costs: Parameters<typeof planAgentToolBatch>[1]; budget: Parameters<typeof planAgentToolBatch>[2] }) {
  return planAgentToolBatch(s.calls, s.costs, s.budget);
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
