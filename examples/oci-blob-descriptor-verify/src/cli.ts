import { readFile } from 'node:fs/promises';
import { verifyOciBlob } from './lib/ociBlobDescriptorVerify';

export async function run(s: { text: string; descriptor: Parameters<typeof verifyOciBlob>[1]; limit: number }) {
  return verifyOciBlob(new TextEncoder().encode(s.text), s.descriptor, s.limit);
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
