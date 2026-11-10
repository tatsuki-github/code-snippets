import { readFile } from 'node:fs/promises';
import { settleWorkflowSignal } from './lib/workflowSignalDeadline';

export function run(s: { events: Parameters<typeof settleWorkflowSignal>[1]; watermark: number }) {
  return settleWorkflowSignal({ id: 'wait', correlation: 'run-1', openedAt: 10, deadline: 50 }, s.events, s.watermark);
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
