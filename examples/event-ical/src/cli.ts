import { readFile } from 'node:fs/promises';
import { serializeIcalEvents } from './lib/eventIcal';

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 2) throw new Error('使い方: npm start -- events.json 2026-11-10T00:00:00Z');
  const input = new TextDecoder('utf-8', { fatal: true }).decode(await readFile(args[0]));
  const events = JSON.parse(input);
  process.stdout.write(serializeIcalEvents(events, args[1]));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
