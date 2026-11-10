import { readFile } from 'node:fs/promises';
import { gateAgentCompletion } from './lib/agentCompletionReceipts';

export function run(s: { plan: Parameters<typeof gateAgentCompletion>[2]; receipts: Parameters<typeof gateAgentCompletion>[3] }) {
  return gateAgentCompletion('run-1', 'team-a', s.plan, s.receipts);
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
