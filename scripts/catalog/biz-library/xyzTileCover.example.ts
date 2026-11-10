import { coverXyzTiles } from './xyzTileCover';

export function run(s: { bbox: Parameters<typeof coverXyzTiles>[0]; zoom: number; limit?: number }) {
  return coverXyzTiles(s.bbox, s.zoom, s.limit);
}
