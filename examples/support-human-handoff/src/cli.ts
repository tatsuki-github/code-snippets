import { readFile } from 'node:fs/promises';
import { decideSupportHandoff } from './lib/supportHandoffDecision';

export function run(s: { cases: Parameters<typeof decideSupportHandoff>[0][] }) {
  return s.cases.map(decideSupportHandoff);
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
