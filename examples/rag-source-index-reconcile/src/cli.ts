import { readFile } from 'node:fs/promises';
import { reconcileRagIndex } from './lib/ragIndexReconcile';

export function run(s: { old: Parameters<typeof reconcileRagIndex>[0]; snapshot: Parameters<typeof reconcileRagIndex>[1] }) {
  return reconcileRagIndex(s.old, s.snapshot);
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
