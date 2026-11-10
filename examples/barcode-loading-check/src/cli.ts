import { readFile } from 'node:fs/promises';
import { auditBarcodeScans } from './lib/scanAudit';

const decoder = new TextDecoder('utf-8', { fatal: true });
const readUtf8 = async (path: string) => decoder.decode(await readFile(path));

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1) throw new Error('使い方: npm start -- scans.json');
  const input = JSON.parse(await readUtf8(args[0]));
  const result = auditBarcodeScans(input.expected, input.scans);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exitCode = !result.complete ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
