// 汎用ファイル関連ユーティリティ（純粋関数）
// - クラスは使用せず、関数型・宣言的に実装

export interface NamedTextFile {
  name: string;
  content: string;
}

export function extractTextFromSlideXML(xml: string): string {
  if (!xml) return '';
  const matches = xml.match(/<a:t>([^<]*)<\/a:t>/g);
  if (!matches || matches.length === 0) return '';

  let extracted = '';
  for (const element of matches) {
    const text = element.replace(/<a:t>|<\/a:t>/g, '').trim();
    if (text) extracted += `${text}\n`;
  }
  return extracted;
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const kilo = 1024;
  const units = ['Bytes', 'KB', 'MB', 'GB'];
  const index = Math.floor(Math.log(bytes) / Math.log(kilo));
  const value = bytes / Math.pow(kilo, index);
  return `${parseFloat(value.toFixed(2))} ${units[index]}`;
}

export function formatMergeFileSize(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function buildMergedText(files: ReadonlyArray<NamedTextFile>): string {
  if (!Array.isArray(files) || files.length === 0) return '';
  return files
    .map(({ name, content }) => `---\n// ${name}\n${content}`)
    .join('\n\n');
}

