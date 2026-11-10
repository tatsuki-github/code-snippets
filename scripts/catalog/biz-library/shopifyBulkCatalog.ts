import { readNdjson } from './ndjsonStream';

export type CatalogProduct = {
  id: string; title: string; variants: { id: string; sku: string | null }[];
};

/** products { id title variants { id sku } } を親子が連続する設定で出力した結果を読む。 */
export async function* readShopifyBulkCatalog(
  chunks: AsyncIterable<Uint8Array> | Iterable<Uint8Array>, maxVariants = 10_000,
): AsyncGenerator<CatalogProduct> {
  if (!Number.isSafeInteger(maxVariants) || maxVariants < 1) throw new RangeError('Invalid Shopify variant limit');
  let product: CatalogProduct | undefined;
  const variantIds = new Set<string>();
  for await (const value of readNdjson(chunks)) {
    const row = value as { id?: unknown; title?: unknown; __parentId?: unknown; sku?: unknown } | null;
    if (typeof row?.id !== 'string') throw new TypeError('Invalid Shopify row ID');
    if (/^gid:\/\/shopify\/Product\/\d+$/.test(row.id) && row.__parentId === undefined && typeof row.title === 'string') {
      if (product) yield product;
      product = { id: row.id, title: row.title, variants: [] };
      variantIds.clear();
    } else if (/^gid:\/\/shopify\/ProductVariant\/\d+$/.test(row.id) && product && row.__parentId === product.id &&
               (typeof row.sku === 'string' || row.sku === null)) {
      if (variantIds.has(row.id) || variantIds.size >= maxVariants) throw new RangeError('Duplicate or excessive Shopify variant');
      variantIds.add(row.id);
      product.variants.push({ id: row.id, sku: row.sku });
    } else {
      throw new TypeError('Unexpected Shopify row or parent');
    }
  }
  if (product) yield product;
}
