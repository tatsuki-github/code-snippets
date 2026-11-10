import { readFile } from 'node:fs/promises';
import { inspectX12PurchaseOrders } from './lib/x12OrderEnvelope';

export function run(s: { edi: string }) {
  return inspectX12PurchaseOrders(s.edi);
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
