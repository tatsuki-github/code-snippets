import { readFile } from 'node:fs/promises';
import { previewGpx } from './lib/gpxPreview';

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1) throw new Error('使い方: npm start -- input.gpx');
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(await readFile(args[0]));
  const preview = previewGpx(xml);
  process.stdout.write(JSON.stringify(preview, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
