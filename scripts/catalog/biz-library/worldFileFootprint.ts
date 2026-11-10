export function rasterWorldFileFootprint(text: string, width: number, height: number) {
  if (![width, height].every((n) => Number.isSafeInteger(n) && n > 0)) throw new RangeError('Invalid raster dimensions');
  const lines = text.trim().split(/\r?\n/).map((line) => line.trim());
  if (lines.length !== 6 || lines.some((line) => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(line))) {
    throw new SyntaxError('Invalid world file coefficients');
  }
  const [a, d, b, e, c, f] = lines.map(Number);
  const determinant = a * e - b * d;
  if (![a, b, c, d, e, f, determinant].every(Number.isFinite) || !determinant) throw new SyntaxError('Singular or invalid world file');
  const corners = [[-0.5, -0.5], [width - 0.5, -0.5], [width - 0.5, height - 0.5], [-0.5, height - 0.5]]
    .map(([column, row]) => ({ x: a * column + b * row + c, y: d * column + e * row + f }));
  if (corners.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y))) throw new RangeError('World file coordinate overflow');
  return { corners, bounds: { minX: Math.min(...corners.map(({ x }) => x)), minY: Math.min(...corners.map(({ y }) => y)),
    maxX: Math.max(...corners.map(({ x }) => x)), maxY: Math.max(...corners.map(({ y }) => y)) } };
}
