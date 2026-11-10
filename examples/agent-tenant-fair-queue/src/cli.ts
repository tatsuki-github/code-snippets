import { readFile } from 'node:fs/promises';
import { pickAgentJobs } from './lib/agentTenantFairQueue';

export function run(s: { tenants: Parameters<typeof pickAgentJobs>[0]; jobs: Parameters<typeof pickAgentJobs>[1]; cursor: string | null; capacity: number; now: number }) {
  return pickAgentJobs(s.tenants, s.jobs, s.cursor, s.capacity, s.now);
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
