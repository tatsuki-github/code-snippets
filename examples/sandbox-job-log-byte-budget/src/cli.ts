import { readFile } from 'node:fs/promises';
import { capSandboxLogs } from './lib/sandboxJobLogByteBudget';

export function run(s: { chunks: { stream: 'stdout' | 'stderr'; bytes: number[] }[]; budget: number }) {
  return capSandboxLogs(s.chunks.map((chunk) => ({ ...chunk, bytes: Uint8Array.from(chunk.bytes) })), s.budget);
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
