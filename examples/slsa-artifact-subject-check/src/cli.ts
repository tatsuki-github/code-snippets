import { readFile } from 'node:fs/promises';
import { matchSlsaSubject } from './lib/slsaSubjectMatch';

export function run(s: { statement: Parameters<typeof matchSlsaSubject>[0]; text: string }) {
  return matchSlsaSubject(s.statement, 'app.bin', new TextEncoder().encode(s.text), {
    builder: 'https://build.example/isolated', buildType: 'https://build.example/types/v1',
  });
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
