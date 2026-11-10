import { readFile } from 'node:fs/promises';
import { updateChatQuota } from './lib/chatQuotaLease';

export function run(s: { limit: number; actions: Parameters<typeof updateChatQuota>[1][] }) {
  let quota: Parameters<typeof updateChatQuota>[0] = { limit: s.limit, used: 0, leases: [] };
  const steps = s.actions.map((action) => {
    const result: ReturnType<typeof updateChatQuota> = updateChatQuota(quota, action);
    quota = result.quota;
    return result.kind;
  });
  return { steps, used: quota.used };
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
