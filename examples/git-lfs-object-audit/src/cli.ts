import { readFile } from 'node:fs/promises';
import { verifyGitLfsObject } from './lib/gitLfsObject';

export function run(s: { pointer: string; text: string }) {
  return verifyGitLfsObject(s.pointer, [new TextEncoder().encode(s.text)]);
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
