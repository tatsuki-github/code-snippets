import { readFile } from 'node:fs/promises';
import { normalizeDicomUid, dicomUidFromUuid } from './lib/dicomUid';

export function run(s: { raw: string; uuid: string }) {
  return { existing: normalizeDicomUid(s.raw), derived: dicomUidFromUuid(s.uuid) };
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
