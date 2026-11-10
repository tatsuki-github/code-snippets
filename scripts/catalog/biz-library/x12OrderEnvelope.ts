export function inspectX12PurchaseOrders(text: string) {
  if (!text.startsWith('ISA') || text.length < 106) throw new SyntaxError('Missing fixed-width X12 ISA');
  const separator = text[3];
  const terminator = text[105];
  if (separator === terminator || /\s/.test(separator + terminator)) throw new SyntaxError('Invalid X12 delimiters');
  const isa = text.slice(0, 105).split(separator);
  const lengths = [2, 10, 2, 10, 2, 15, 2, 15, 6, 4, 1, 5, 9, 1, 1, 1];
  if (isa.length !== 17 || lengths.some((length, i) => isa[i + 1].length !== length) ||
      !/^\d{9}$/.test(isa[13]) || isa[16] === terminator || /\s/.test(isa[16])) throw new SyntaxError('Invalid X12 ISA');
  const body = text.slice(106).trim();
  if (!body.endsWith(terminator)) throw new SyntaxError('Missing X12 segment terminator');
  const rows = body.slice(0, -1).split(terminator).map((row) => row.trimStart().split(separator));
  const gs = rows[0], ge = rows.at(-2), iea = rows.at(-1);
  if (gs?.[0] !== 'GS' || gs[1] !== 'PO' || !/^\d{1,9}$/.test(gs[6]) || ge?.[0] !== 'GE' ||
      ge[2] !== gs[6] || iea?.[0] !== 'IEA' || !/^\d{1,5}$/.test(iea[1]) ||
      Number(iea[1]) !== 1 || iea[2] !== isa[13]) throw new SyntaxError('Invalid X12 group or interchange trailer');
  const orders: { control: string; order: string }[] = [];
  const seen = new Set<string>();
  let start = -1, control = '', order = '';
  for (let i = 1; i < rows.length - 2; i++) {
    const row = rows[i];
    if (start < 0) {
      if (row[0] !== 'ST' || row[1] !== '850' || !row[2] || seen.has(row[2])) throw new SyntaxError('Invalid X12 ST');
      start = i;
      control = row[2];
      order = '';
      seen.add(control);
    } else if (row[0] === 'SE') {
      if (!order || row[2] !== control || !/^\d+$/.test(row[1]) || Number(row[1]) !== i - start + 1) {
        throw new SyntaxError('Invalid X12 SE or transaction length');
      }
      orders.push({ control, order });
      start = -1;
    } else if (row[0] === 'BEG') {
      if (order || !row[3]) throw new SyntaxError('Invalid X12 BEG');
      order = row[3];
    } else if (['ISA', 'GS', 'ST', 'GE', 'IEA'].includes(row[0])) throw new SyntaxError('Unexpected X12 envelope segment');
  }
  if (start !== -1 || !orders.length || !/^\d+$/.test(ge[1]) || Number(ge[1]) !== orders.length) throw new SyntaxError('Invalid X12 transaction count');
  return { interchange: isa[13], group: gs[6], orders };
}
