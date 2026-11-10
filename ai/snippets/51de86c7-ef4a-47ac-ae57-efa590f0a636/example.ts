import { rasterWorldFileFootprint } from './worldFileFootprint';

export function run(s: { world: string; width: number; height: number }) {
  return rasterWorldFileFootprint(s.world, s.width, s.height);
}
