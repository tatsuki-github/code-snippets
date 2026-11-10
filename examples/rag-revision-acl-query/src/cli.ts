import { readFile } from 'node:fs/promises';
import { selectRagVisibleRevisions } from './lib/ragRevisionAcl';

export function run(s: { rows: Parameters<typeof selectRagVisibleRevisions>[0]; groups: string[] }) {
  return selectRagVisibleRevisions(s.rows, { tenant: 'a', groups: new Set(s.groups), now: 10 });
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
