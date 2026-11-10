import { readFile } from 'node:fs/promises';
import { selectAcceptLanguage } from './lib/acceptLanguage';

export function run(s: { supported: string[]; headers: (string | null)[] }) {
  return s.headers.map((header) => selectAcceptLanguage(header, s.supported));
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
