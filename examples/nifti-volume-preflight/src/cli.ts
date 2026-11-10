import { readFile } from 'node:fs/promises';
import { inspectNifti1Volume } from './lib/nifti1VolumeHeader';

export function run(s: { dims: number[]; little: boolean; datatype: number; bitpix: number }) {
  const header = new Uint8Array(348);
  const view = new DataView(header.buffer);
  view.setInt32(0, 348, s.little);
  view.setInt16(40, s.dims.length, s.little);
  s.dims.forEach((dim, i) => view.setInt16(42 + i * 2, dim, s.little));
  view.setInt16(70, s.datatype, s.little);
  view.setInt16(72, s.bitpix, s.little);
  view.setFloat32(108, 352, s.little);
  header.set(new TextEncoder().encode('n+1\0'), 344);
  return inspectNifti1Volume(header);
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
