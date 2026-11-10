import { readFile } from 'node:fs/promises';
import { decodeCanIntelSignal } from './lib/canIntelSignal';

export function run(s: { hex: string; signal: Parameters<typeof decodeCanIntelSignal>[1] }) {
  return decodeCanIntelSignal(s.hex, s.signal);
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
