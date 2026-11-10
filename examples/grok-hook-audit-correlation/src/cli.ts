import { readFile } from 'node:fs/promises';
import { correlateGrokHookAudit } from './lib/grokHookAuditCorrelation';

export function run(s: { records: Parameters<typeof correlateGrokHookAudit>[0]; events: Parameters<typeof correlateGrokHookAudit>[1] }) {
  return correlateGrokHookAudit(s.records, s.events);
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
