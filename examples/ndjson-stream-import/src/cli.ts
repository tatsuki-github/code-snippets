import { readFile } from 'node:fs/promises';
import { readNdjson } from './lib/ndjsonStream';

export async function run(s: { text: string; maxLineBytes: number }) {
  const bytes = new TextEncoder().encode(s.text);
  const values: unknown[] = [];
  for await (const value of readNdjson(Array.from(bytes, (byte) => Uint8Array.of(byte)), s.maxLineBytes)) {
    values.push(value);
  }
  return values;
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
