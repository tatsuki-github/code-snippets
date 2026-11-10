import { readFile } from 'node:fs/promises';
import { verifyPortRoute } from './lib/unlocodePortRouting';

export function run(s: { csv: string; route: string[]; statuses: string[] }) {
  return verifyPortRoute(s.csv, s.route, new Set(s.statuses));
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
