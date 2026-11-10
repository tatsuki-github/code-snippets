type Block = { id: string; page: number; column: number; x: number; y: number; text: string };

export function orderOcrTextBlocks(blocks: readonly Block[], rowTolerance: number) {
  if (!Number.isFinite(rowTolerance) || rowTolerance < 0 || blocks.length > 20_000) throw new RangeError('Invalid OCR row tolerance or block count');
  const ids = new Set<string>();
  for (const block of blocks) {
    if (!block.id || ids.has(block.id) || !Number.isSafeInteger(block.page) || block.page < 1 ||
        !Number.isSafeInteger(block.column) || block.column < 1 ||
        ![block.x, block.y].every((n) => Number.isFinite(n) && n >= 0) ||
        typeof block.text !== 'string' || !block.text.trim()) throw new TypeError('Invalid OCR block');
    ids.add(block.id);
  }
  const order = [...blocks].sort((a, b) => a.page - b.page || a.column - b.column || a.y - b.y || a.x - b.x);
  const rows: Block[][] = [];
  for (const block of order) {
    const row = rows.at(-1), first = row?.[0];
    if (first?.page === block.page && first.column === block.column && block.y - first.y <= rowTolerance) row!.push(block);
    else rows.push([block]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x || a.y - b.y || (a.id < b.id ? -1 : 1));
    return { page: row[0].page, column: row[0].column, ids: row.map(({ id }) => id), text: row.map(({ text }) => text.trim()).join(' ') };
  });
}
