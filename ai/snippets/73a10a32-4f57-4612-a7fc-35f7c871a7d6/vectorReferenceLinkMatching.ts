import {
  parseBaseNameFromVectorSearchTitle,
  stripVectorSearchPageSuffix,
} from './vectorSearchTitle';

function isPdfFile(fileName: string | undefined | null): boolean {
  return fileName?.toLowerCase().endsWith('.pdf') ?? false;
}

function resolveReferenceFileName(resultTitle: string, fileName?: string): string {
  if (fileName) return fileName;
  return (
    parseBaseNameFromVectorSearchTitle(resultTitle) ??
    stripVectorSearchPageSuffix(resultTitle)
  );
}

/**
 * 参考文献リンクテキストとベクトル検索結果のタイトルを比較する。
 * ファイル単位リンクと旧形式（ページ suffix 付き）の両方に対応する。
 */
export function matchVectorReferenceLinkText(
  linkText: string,
  resultTitle: string,
  fileName?: string,
): boolean {
  if (linkText === resultTitle) {
    return true;
  }

  const resolvedFileName = resolveReferenceFileName(resultTitle, fileName);
  const parsedLink =
    parseBaseNameFromVectorSearchTitle(linkText) ?? stripVectorSearchPageSuffix(linkText);

  if (parsedLink === resolvedFileName) {
    return true;
  }

  if (isPdfFile(resolvedFileName) && linkText === resolvedFileName) {
    return true;
  }

  const normalizedResultTitle = stripVectorSearchPageSuffix(resultTitle);
  return linkText === normalizedResultTitle;
}
