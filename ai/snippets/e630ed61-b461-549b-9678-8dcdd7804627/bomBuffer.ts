/**
 * BOM 付き CSV 用バッファ。移植元 constants.ts と同様。
 */
export const UTF8_BOM = '\uFEFF';

export function createBomBuffer(content: string): { buffer: Buffer; length: number } {
  const contentWithBom = UTF8_BOM + content;
  const buffer = Buffer.from(contentWithBom, 'utf-8');
  return { buffer, length: buffer.length };
}
