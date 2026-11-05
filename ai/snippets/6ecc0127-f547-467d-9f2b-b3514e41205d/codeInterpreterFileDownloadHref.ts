/**
 * コード実行成果物の Markdown ダウンロードリンク（`#?index=` / `#?fileId=`）を解析する。
 * react-markdown が絶対 URL に正規化した hash 付き href にも対応する。
 */

export type CodeInterpreterFileDownloadTarget =
  | { kind: 'index'; index: number }
  | { kind: 'fileId'; fileId: string };

function hashQueryFromHref(href: string): string | null {
  const trimmed = href.trim();
  if (!trimmed) return null;
  const hashIdx = trimmed.indexOf('#');
  if (hashIdx < 0) return null;
  const hash = trimmed.slice(hashIdx + 1);
  if (!hash.startsWith('?')) return null;
  return hash.slice(1);
}

export function parseCodeInterpreterFileDownloadHref(
  href: string | undefined | null,
): CodeInterpreterFileDownloadTarget | null {
  if (!href || typeof href !== 'string') return null;
  const query = hashQueryFromHref(href);
  if (query === null) return null;
  const params = new URLSearchParams(query);
  const fileId = params.get('fileId');
  if (fileId && fileId.trim()) {
    return { kind: 'fileId', fileId: fileId.trim() };
  }
  const indexRaw = params.get('index');
  if (indexRaw === null || indexRaw === '') return null;
  if (/^\d+$/.test(indexRaw)) {
    return { kind: 'index', index: Number.parseInt(indexRaw, 10) };
  }
  // 旧フォールバック: map 未登録時に fileId を index に載せてしまったリンク
  return { kind: 'fileId', fileId: indexRaw };
}

export function isCodeInterpreterFileDownloadHref(href: string | undefined | null): boolean {
  return parseCodeInterpreterFileDownloadHref(href) !== null;
}

/** Azure CI 等が書く sandbox: / attachment: プロトコルか */
export function isSandboxOrAttachmentHref(href: string | undefined | null): boolean {
  if (!href || typeof href !== 'string') return false;
  return /^(sandbox|attachment):/i.test(href.trim());
}

export type CodeInterpreterDownloadFile = {
  id?: string | null;
  name?: string | null;
};

function basenameFromPath(path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '');
  const parts = normalized.split('/').filter(Boolean);
  return parts[parts.length - 1] || normalized;
}

function findResponseFileByName<T extends CodeInterpreterDownloadFile>(
  responseFiles: T[],
  fileName: string,
): T | null {
  const wanted = fileName.trim().toLowerCase();
  if (!wanted) return null;
  return (
    responseFiles.find((f) => (f.name || '').trim().toLowerCase() === wanted && f.id) ?? null
  );
}

export function resolveCodeInterpreterDownloadFile<T extends CodeInterpreterDownloadFile>(
  href: string | undefined | null,
  responseFiles: T[] | undefined,
): T | null {
  if (!href || typeof href !== 'string' || !responseFiles || responseFiles.length === 0) {
    return null;
  }
  const target = parseCodeInterpreterFileDownloadHref(href);
  if (target) {
    if (target.kind === 'index') {
      const byIndex = responseFiles[target.index];
      if (byIndex?.id) return byIndex;
      return null;
    }
    return responseFiles.find((f) => f.id === target.fileId) ?? null;
  }

  const trimmed = href.trim();
  const attachmentMatch = trimmed.match(/^attachment:\/\/?(.+)$/i);
  if (attachmentMatch) {
    const idOrName = decodeURIComponent(attachmentMatch[1].trim());
    const byId = responseFiles.find((f) => f.id === idOrName);
    if (byId?.id) return byId;
    return findResponseFileByName(responseFiles, basenameFromPath(idOrName));
  }

  const sandboxMatch = trimmed.match(/^sandbox:(.+)$/i);
  if (sandboxMatch) {
    const path = sandboxMatch[1].trim();
    return findResponseFileByName(responseFiles, basenameFromPath(path));
  }

  return null;
}

/** 注釈リンク用 href。index が分かるときは従来どおり、無いときは fileId を使う */
export function buildCodeInterpreterFileDownloadHref(params: {
  fileId: string;
  fileIndex?: number;
}): string {
  if (typeof params.fileIndex === 'number' && Number.isFinite(params.fileIndex) && params.fileIndex >= 0) {
    return `#?index=${params.fileIndex}`;
  }
  return `#?fileId=${encodeURIComponent(params.fileId)}`;
}

/**
 * モデルが書いた sandbox: / attachment: を、従来の `#?index=` / `#?fileId=` に置換する。
 * responseFiles で解決できないリンクは原文のまま残す（描画側で DL ハンドラに回す）。
 */
export function rewriteSandboxAttachmentMarkdownLinks(
  content: string,
  responseFiles: CodeInterpreterDownloadFile[] | undefined,
): string {
  if (!content || !responseFiles || responseFiles.length === 0) return content;
  return content.replace(
    /\[([^\]]+)\]\(((?:sandbox|attachment):[^)\s]+)\)/gi,
    (full, label: string, href: string) => {
      const file = resolveCodeInterpreterDownloadFile(href, responseFiles);
      if (!file?.id) return full;
      const fileIndex = responseFiles.findIndex((f) => f.id === file.id);
      const dlHref = buildCodeInterpreterFileDownloadHref({
        fileId: file.id,
        fileIndex: fileIndex >= 0 ? fileIndex : undefined,
      });
      return `[${label}](${dlHref})`;
    },
  );
}

/**
 * 解決できない sandbox:/attachment: Markdown リンクをプレーンテキストに戻す。
 * responseFiles で解決できるものは残し、rewrite 後に呼ぶ想定。
 */
export function stripUnresolvedSandboxAttachmentMarkdownLinks(
  content: string,
  responseFiles?: CodeInterpreterDownloadFile[],
): string {
  if (!content) return content;
  return content.replace(
    /\[([^\]]+)\]\(((?:sandbox|attachment):[^)\s]+)\)/gi,
    (full, label: string, href: string) => {
      if (responseFiles && responseFiles.length > 0) {
        const file = resolveCodeInterpreterDownloadFile(href, responseFiles);
        if (file?.id) return full;
      }
      return label;
    },
  );
}
