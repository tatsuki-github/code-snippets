import { readFile } from 'node:fs/promises';
import { readShopifyBulkCatalog } from './lib/shopifyBulkCatalog';

export async function run(s: { rows: unknown[] }) {
  const chunks = s.rows.map((row) => new TextEncoder().encode(JSON.stringify(row) + '\n'));
  const products = [];
  for await (const product of readShopifyBulkCatalog(chunks)) products.push(product);
  return products;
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
