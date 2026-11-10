import { readFile } from 'node:fs/promises';
import { decideDocAiIntake } from './lib/docAiIntakeIdentity';

export function run(s: { rows: Parameters<typeof decideDocAiIntake>[0]; input: Parameters<typeof decideDocAiIntake>[1] }) {
  return decideDocAiIntake(s.rows, s.input);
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
