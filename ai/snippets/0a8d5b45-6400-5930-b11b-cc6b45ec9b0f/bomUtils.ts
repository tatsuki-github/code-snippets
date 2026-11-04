/**
 * BOM（Byte Order Mark）関連のユーティリティ関数
 */

export const UTF8_BOM = '\uFEFF';

export function addBOMToString(content: string): string {
  if (content.startsWith(UTF8_BOM)) return content;
  return UTF8_BOM + content;
}

export function addBOMToCSV(csvData: string): string {
  return addBOMToString(csvData);
}

export function createBlobWithBOM(content: string, type: string = 'text/csv;charset=utf-8'): Blob {
  const bomBuffer = new Uint8Array([0xEF, 0xBB, 0xBF]);
  const contentBuffer = new TextEncoder().encode(content);
  return new Blob([bomBuffer, contentBuffer], { type });
}

export function hasBOM(content: string): boolean {
  return content.startsWith(UTF8_BOM);
}
