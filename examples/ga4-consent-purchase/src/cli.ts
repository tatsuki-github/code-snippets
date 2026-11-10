import { readFile } from 'node:fs/promises';
import { buildGa4Purchase, type Purchase } from './lib/ga4PurchaseEvent';

export function run(order: Purchase) {
  return { measurement: buildGa4Purchase(order), withoutConsent: buildGa4Purchase({ ...order, analyticsAllowed: false }) };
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
