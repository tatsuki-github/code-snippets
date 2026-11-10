type Box = { category_id: number; bbox: [number, number, number, number]; iscrowd?: number };

export function convertCocoBoxes(size: { width: number; height: number }, categoryIds: readonly number[], boxes: readonly Box[]) {
  const { width, height } = size;
  if (![width, height].every((n) => Number.isSafeInteger(n) && n > 0)) throw new RangeError('Invalid image size');
  const classes = new Map(categoryIds.map((id, i) => [id, i]));
  if (classes.size !== categoryIds.length || categoryIds.some((id) => !Number.isSafeInteger(id) || id < 0)) {
    throw new TypeError('Invalid category IDs');
  }
  return boxes.flatMap(({ category_id, bbox, iscrowd }) => {
    if (iscrowd === 1) return [];
    const classIndex = classes.get(category_id);
    const [x, y, w, h] = bbox;
    if (classIndex === undefined || bbox.length !== 4 || !bbox.every(Number.isFinite) ||
        w <= 0 || h <= 0 || !Number.isFinite(x + w) || !Number.isFinite(y + h)) throw new TypeError('Invalid COCO box');
    const left = Math.max(0, x);
    const top = Math.max(0, y);
    const right = Math.min(width, x + w);
    const bottom = Math.min(height, y + h);
    if (left >= right || top >= bottom) return [];
    return [{ classIndex, x: (left + right) / (2 * width), y: (top + bottom) / (2 * height),
      width: (right - left) / width, height: (bottom - top) / height }];
  });
}
