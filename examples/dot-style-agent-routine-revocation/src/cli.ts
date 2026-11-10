import { readFile } from 'node:fs/promises';
import { resolveAgentRoutineAccess } from './lib/agentRoutineRevocation';

export function run(s: { required: Parameters<typeof resolveAgentRoutineAccess>[0]; connected: Parameters<typeof resolveAgentRoutineAccess>[1] }) {
  return resolveAgentRoutineAccess(s.required, s.connected);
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
