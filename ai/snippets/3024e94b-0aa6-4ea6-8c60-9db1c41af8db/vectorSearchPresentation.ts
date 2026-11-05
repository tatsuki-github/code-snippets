/**
 * ベクトル検索APIの表示用整形（プロンプト本文・参考文献行・Blobパス）
 */

const FILES_CONTAINER = 'files';

function isPdfFileName(fileName: string | undefined | null): boolean {
  return !!fileName && fileName.toLowerCase().endsWith('.pdf');
}

function resolvedReferenceFileName(result: { title: string; fileName?: string }): string {
  return (
    result.fileName ||
    (result.title?.match(/^(.+?)\s+\d+ページ$/) || [])[1] ||
    result.title ||
    ''
  );
}

/** 参考文献用。JSON はチャンクごとに page が分かれても 1 ファイル 1 行にまとめる */
function isJsonReferenceFile(result: { title: string; fileName?: string }): boolean {
  return resolvedReferenceFileName(result).toLowerCase().endsWith('.json');
}

function yearMonthFromUploadedAt(uploadedAt: string): string {
  const d = new Date(uploadedAt);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}${m}`;
}

function fileExtensionFromName(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx === -1 ? '' : fileName.substring(idx);
}

export function formatVectorReferenceTitle(result: {
  title: string;
  fileName?: string;
}): string {
  let fileName =
    result.fileName ||
    (result.title?.match(/^(.+?)\s+\d+ページ$/) || [])[1] ||
    result.title;
  return isPdfFileName(fileName) ? result.title : result.title.replace(/\s+\d+ページ$/, '');
}

export function buildVectorSearchPrompt(searchQuery: string, rawResults: unknown[]): string {
  let contextList: string[] = [];
  if (Array.isArray(rawResults)) {
    contextList = rawResults.map((r: any) => r?.meta?.text || r?.text || r?.content || JSON.stringify(r));
  } else if (rawResults) {
    contextList = [JSON.stringify(rawResults)];
  }
  const context =
    contextList.length > 0 && contextList.some(Boolean) ? contextList.join('\n') : '（検索結果なし）';
  return `検索結果\n${context}\n上記の内容に基づいて「${searchQuery}」に答えてください。`;
}

export function buildVectorReferenceMarkdownLines(
  vectorSearchResults: Array<{
    hasOriginalFile?: boolean;
    fileId?: string;
    page?: number;
    title: string;
    fileName?: string;
  }>
): string {
  const hasOriginalFileResults = vectorSearchResults.filter(
    (result) => result.hasOriginalFile === true || result.hasOriginalFile === undefined
  );
  if (hasOriginalFileResults.length === 0) {
    return '';
  }
  const groupedResults = new Map<string, (typeof vectorSearchResults)[0]>();
  for (const result of hasOriginalFileResults) {
    const key = isJsonReferenceFile(result)
      ? `json:${result.fileId}`
      : `${result.fileId}-${result.page}`;
    if (!groupedResults.has(key)) {
      groupedResults.set(key, result);
    }
  }
  return Array.from(groupedResults.values())
    .map((result) => {
      const formattedTitle = formatVectorReferenceTitle(result);
      return `- [${formattedTitle}](#)`;
    })
    .join('\n');
}

export type VectorSearchResultRowInput = {
  index: number;
  title: string;
  description: string;
  fileId: string;
  fileName: string;
  page: number;
  storeId: string;
  groupId: string;
  chunkIndex: number;
  chunkText: string;
  uploadedAt: string;
  type: string;
  hasOriginalFile: boolean;
};

export function enrichVectorSearchResultRow(
  row: VectorSearchResultRowInput,
  workspaceId: string
): Record<string, unknown> {
  const yearMonth = yearMonthFromUploadedAt(row.uploadedAt);
  const ext = fileExtensionFromName(row.fileName);
  const pageJsonBlobPath =
    yearMonth && row.fileId
      ? `${yearMonth}/${workspaceId}/${row.groupId}/${row.storeId}/${row.fileId}/page-${row.page}.json`
      : undefined;
  const originalFileBlobPath =
    yearMonth && row.fileId && row.hasOriginalFile
      ? `${yearMonth}/${workspaceId}/${row.groupId}/${row.storeId}/${row.fileId}${ext}`
      : undefined;

  return {
    ...row,
    blobContainer: FILES_CONTAINER,
    ...(pageJsonBlobPath ? { pageJsonBlobPath } : {}),
    ...(originalFileBlobPath ? { originalFileBlobPath } : {}),
  };
}
