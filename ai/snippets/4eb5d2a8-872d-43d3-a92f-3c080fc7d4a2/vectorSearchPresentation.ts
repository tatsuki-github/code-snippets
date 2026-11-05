/**
 * ベクトル検索APIの表示用整形（プロンプト本文・参考文献行・Blobパス）
 */

const FILES_CONTAINER = 'files';

const VECTOR_SEARCH_PAGE_TITLE_SUFFIX = /\s+(?:\d+|\d+[–-]\d+)ページ$/;
const VECTOR_SEARCH_PAGE_TITLE_CAPTURE = /^(.+?)\s+(?:\d+|\d+[–-]\d+)ページ$/;

function isPdfFileName(fileName: string | undefined | null): boolean {
  return !!fileName && fileName.toLowerCase().endsWith('.pdf');
}

function isPptxFileName(fileName: string | undefined | null): boolean {
  return !!fileName && fileName.toLowerCase().endsWith('.pptx');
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
  const fileName =
    result.fileName ||
    (result.title?.match(VECTOR_SEARCH_PAGE_TITLE_CAPTURE) || [])[1] ||
    result.title;
  if (isPdfFileName(fileName)) {
    return fileName;
  }
  return result.title.replace(VECTOR_SEARCH_PAGE_TITLE_SUFFIX, '');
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

function escapeMarkdownLinkLabel(title: string): string {
  return title.replace(/\[/g, '［').replace(/\]/g, '］');
}

/** エージェント回答末尾に付ける参考文献行（## 参考文献 は含めない）。ヒット1件=1行（[n]） */
export function buildVectorReferenceMarkdownLines(
  vectorSearchResults: Array<{
    hasOriginalFile?: boolean;
    fileId?: string;
    page?: number;
    title: string;
    fileName?: string;
    index?: number;
  }>
): string {
  const hasOriginalFileResults = vectorSearchResults.filter(
    (result) => result.hasOriginalFile === true || result.hasOriginalFile === undefined
  );
  if (hasOriginalFileResults.length === 0) {
    return '';
  }
  return hasOriginalFileResults
    .map((result, i) => {
      const n =
        typeof result.index === 'number' && Number.isInteger(result.index) && result.index >= 1
          ? result.index
          : i + 1;
      const formattedTitle = escapeMarkdownLinkLabel(formatVectorReferenceTitle(result));
      return `- [${n}] [${formattedTitle}](#?vs=${n})`;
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
  pages?: number[];
  storeId: string;
  groupId: string;
  chunkIndex: number;
  chunkText: string;
  uploadedAt: string;
  type: string;
  hasOriginalFile: boolean;
  /** Nova IMAGE チャンク（スキャン PDF ページ等） */
  isImage?: boolean;
  imageMimeType?: string;
};

export function buildOriginalFileBlobPathForRow(
  workspaceId: string,
  params: {
    groupId: string;
    storeId: string;
    fileId: string;
    fileName: string;
    uploadedAt: string;
  },
): string | undefined {
  const yearMonth = yearMonthFromUploadedAt(params.uploadedAt);
  if (!yearMonth || !params.fileId) return undefined;
  const ext = fileExtensionFromName(params.fileName);
  if (!ext) return undefined;
  return `${yearMonth}/${workspaceId}/${params.groupId}/${params.storeId}/${params.fileId}${ext}`;
}

export function buildOriginalPagePngBlobPathForRow(
  workspaceId: string,
  params: {
    groupId: string;
    storeId: string;
    fileId: string;
    fileName: string;
    uploadedAt: string;
    page: number;
  },
): string | undefined {
  if (!isPptxFileName(params.fileName)) return undefined;
  const yearMonth = yearMonthFromUploadedAt(params.uploadedAt);
  if (!yearMonth || !params.fileId) return undefined;
  if (!Number.isFinite(params.page) || params.page < 1) return undefined;
  return `${yearMonth}/${workspaceId}/${params.groupId}/${params.storeId}/${params.fileId}/page-${Math.floor(params.page)}.png`;
}

export function enrichVectorSearchResultRow(
  row: VectorSearchResultRowInput,
  workspaceId: string
): Record<string, unknown> {
  const yearMonth = yearMonthFromUploadedAt(row.uploadedAt);
  const pageJsonBlobPath =
    yearMonth && row.fileId
      ? `${yearMonth}/${workspaceId}/${row.groupId}/${row.storeId}/${row.fileId}/page-${row.page}.json`
      : undefined;
  const originalFileBlobPath = row.hasOriginalFile
    ? buildOriginalFileBlobPathForRow(workspaceId, {
        groupId: row.groupId,
        storeId: row.storeId,
        fileId: row.fileId,
        fileName: row.fileName,
        uploadedAt: row.uploadedAt,
      })
    : undefined;
  const pagePngBlobPath = buildOriginalPagePngBlobPathForRow(workspaceId, {
    groupId: row.groupId,
    storeId: row.storeId,
    fileId: row.fileId,
    fileName: row.fileName,
    uploadedAt: row.uploadedAt,
    page: row.page,
  });

  return {
    ...row,
    blobContainer: FILES_CONTAINER,
    ...(pageJsonBlobPath ? { pageJsonBlobPath } : {}),
    ...(originalFileBlobPath ? { originalFileBlobPath } : {}),
    ...(pagePngBlobPath ? { pagePngBlobPath } : {}),
  };
}
