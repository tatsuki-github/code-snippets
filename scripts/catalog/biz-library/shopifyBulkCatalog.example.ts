import { readShopifyBulkCatalog } from './shopifyBulkCatalog';

export async function run(s: { rows: unknown[] }) {
  const chunks = s.rows.map((row) => new TextEncoder().encode(JSON.stringify(row) + '\n'));
  const products = [];
  for await (const product of readShopifyBulkCatalog(chunks)) products.push(product);
  return products;
}
