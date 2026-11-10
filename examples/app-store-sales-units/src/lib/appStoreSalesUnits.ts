import { parseCsv } from './csv';

export function sumAppStoreSalesUnits(tsv: string, maxRows = 100_000) {
  if (!Number.isSafeInteger(maxRows) || maxRows < 1) throw new RangeError('Invalid sales row limit');
  const [header, ...rows] = parseCsv(tsv, { delimiter: '\t', quotes: 'literal', maxRows: maxRows + 1 });
  const names = ['SKU', 'Country Code', 'Units'];
  const positions = names.map((name) => header?.indexOf(name) ?? -1);
  if (!header || new Set(header).size !== header.length || positions.includes(-1)) throw new TypeError('Invalid sales report header');
  const [skuIndex, countryIndex, unitsIndex] = positions;
  const totals = new Map<string, { sku: string; country: string; units: number }>();
  for (const row of rows) {
    const [sku, country, rawUnits] = [row[skuIndex], row[countryIndex], row[unitsIndex]];
    if (row.length !== header.length || !sku || !/^[A-Z]{2}$/.test(country) || !/^-?\d+$/.test(rawUnits)) {
      throw new TypeError('Invalid sales report row');
    }
    const key = JSON.stringify([sku, country]);
    const units = Number(rawUnits);
    const total = (totals.get(key)?.units ?? 0) + units;
    if (!Number.isSafeInteger(units) || !Number.isSafeInteger(total)) throw new RangeError('Sales units exceed safe integer range');
    totals.set(key, { sku, country, units: total });
  }
  return [...totals.values()];
}
