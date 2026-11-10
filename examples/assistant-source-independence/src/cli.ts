import { readFile } from 'node:fs/promises';
import { checkIndependentReports } from './lib/assistantSourceIndependence';

export function run(s: { reports: Parameters<typeof checkIndependentReports>[0]; publishers: Parameters<typeof checkIndependentReports>[1]; quorum: number }) {
  return checkIndependentReports(s.reports, s.publishers, s.quorum);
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
