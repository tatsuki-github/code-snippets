const GTIN = /^(?:\d{8}|\d{12,14})$/;
const QUALIFIER = /^[!"%&'()*+,\-./0-9:;<=>?A-Z_a-z]{1,20}$/;
export type Gs1Product = { gtin: string; lot?: string; serial?: string };

/** GTIN-8/12/13/14 のチェックディジットを検査し、Digital Link の 14 桁形式へ揃える。 */
export function toGtin14(gtin: string): string {
  if (typeof gtin !== 'string' || !GTIN.test(gtin) || /^0+$/.test(gtin)) throw new TypeError('invalid GTIN length or digits');
  let sum = 0;
  for (let i = gtin.length - 2, weight = 3; i >= 0; i--, weight = 4 - weight) sum += Number(gtin[i]) * weight;
  if (Number(gtin.at(-1)) !== (10 - sum % 10) % 10) throw new RangeError('invalid GTIN check digit');
  return gtin.padStart(14, '0');
}

function segment(value: string): string {
  if (typeof value !== 'string' || !QUALIFIER.test(value) || value === '.' || value === '..') throw new TypeError('invalid GS1 lot or serial');
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => '%' + char.charCodeAt(0).toString(16).toUpperCase());
}

/** 事業者が管理する HTTPS オリジンに GTIN、ロット、シリアルのパスを組み立てる。 */
export function buildGs1ProductLink(origin: string, product: Gs1Product): string {
  const base = new URL(origin);
  if (base.protocol !== 'https:' || base.href !== base.origin + '/') throw new TypeError('a bare HTTPS resolver origin is required');
  const paths = ['01', toGtin14(product.gtin)];
  if (product.lot !== undefined) paths.push('10', segment(product.lot));
  if (product.serial !== undefined) paths.push('21', segment(product.serial));
  return base.origin + '/' + paths.join('/');
}
