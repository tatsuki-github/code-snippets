import { convertCocoBoxes } from './cocoYoloBoxes';

export function run(s: { size: Parameters<typeof convertCocoBoxes>[0]; categories: number[]; boxes: Parameters<typeof convertCocoBoxes>[2] }) {
  return convertCocoBoxes(s.size, s.categories, s.boxes);
}
