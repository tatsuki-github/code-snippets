import { readFile } from 'node:fs/promises';
import { chooseSandboxRestore } from './lib/microvmSnapshotRestoreApproval';

export function run(s: { snapshot: Parameters<typeof chooseSandboxRestore>[0]; target: Parameters<typeof chooseSandboxRestore>[1]; now: number }) {
  return chooseSandboxRestore(s.snapshot, s.target, s.now);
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
