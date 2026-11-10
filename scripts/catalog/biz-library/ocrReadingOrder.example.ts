import { orderOcrTextBlocks } from './ocrReadingOrder';

export function run(s: { blocks: Parameters<typeof orderOcrTextBlocks>[0]; tolerance: number }) {
  return orderOcrTextBlocks(s.blocks, s.tolerance);
}
