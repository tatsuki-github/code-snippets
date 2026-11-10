import { readFile } from 'node:fs/promises';
import { planAgentDependencyRefresh } from './lib/agentReplanDependencies';

export function run(s: { steps: Parameters<typeof planAgentDependencyRefresh>[0]; changed: string[]; complete: string[] }) {
  return planAgentDependencyRefresh(s.steps, s.changed, s.complete);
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
