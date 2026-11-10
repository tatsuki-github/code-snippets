type Bounds = { west: number; east: number; south: number; north: number };

export function coverXyzTiles(bounds: Bounds, zoom: number, limit = 10_000) {
  const { west, east, south, north } = bounds;
  const maxLat = 85.0511287798066;
  if (!Number.isInteger(zoom) || zoom < 0 || zoom > 22 || !Number.isSafeInteger(limit) || limit < 1 ||
      ![west, east, south, north].every(Number.isFinite) || Math.abs(west) > 180 || Math.abs(east) > 180 ||
      south < -maxLat || north > maxLat || south > north) throw new RangeError('Invalid XYZ bounds');
  const n = 2 ** zoom;
  const clamp = (value: number) => Math.max(0, Math.min(n - 1, Math.floor(value)));
  const x = (lng: number) => clamp((lng + 180) / 360 * n);
  const y = (lat: number) => clamp((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n);
  const first = y(north), last = y(south);
  const left = x(west), right = x(east);
  const ranges = west <= east ? [[left, right]] : right >= left - 1 ? [[0, n - 1]] : [[0, right], [left, n - 1]];
  const width = ranges.reduce((sum, [start, end]) => sum + end - start + 1, 0);
  if (width * (last - first + 1) > limit) throw new RangeError('XYZ tile limit exceeded');
  const tiles: { z: number; x: number; y: number }[] = [];
  for (const [start, end] of ranges) {
    for (let col = start; col <= end; col++) for (let row = first; row <= last; row++) tiles.push({ z: zoom, x: col, y: row });
  }
  return tiles;
}
