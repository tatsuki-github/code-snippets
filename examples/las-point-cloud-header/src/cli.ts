import { readFile } from 'node:fs/promises';
import { inspectLas12Header } from './lib/las12Header';

export function run(s: { count: number; fileSize: number }) {
  const header = new Uint8Array(227);
  header.set(new TextEncoder().encode('LASF'));
  const view = new DataView(header.buffer);
  view.setUint8(24, 1);
  view.setUint8(25, 2);
  view.setUint16(94, 227, true);
  view.setUint32(96, 227, true);
  view.setUint16(105, 20, true);
  view.setUint32(107, s.count, true);
  [131, 139, 147].forEach((p) => view.setFloat64(p, 0.01, true));
  [179, 195, 211].forEach((p, i) => view.setFloat64(p, i + 10, true));
  return inspectLas12Header(header, s.fileSize);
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
