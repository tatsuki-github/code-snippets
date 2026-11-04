/** バイト列を UTF-8 文字列へデコードする（HTML meta charset / BOM / 候補エンコーディング） */

export type DecodeTextBytesOptions = {
  fileName?: string;
  /** true のとき HTML 先頭から charset を優先解釈する */
  preferHtmlMeta?: boolean;
};

const FALLBACK_LABELS = ['utf-8', 'shift_jis', 'euc-jp', 'iso-2022-jp', 'windows-1252'] as const;

const HTML_CHARSET_PATTERNS = [
  /<meta[^>]+charset\s*=\s*["']?\s*([^"'\s;>]+)/i,
  /<meta[^>]+content\s*=\s*["'][^"']*charset\s*=\s*([^"'\s;>]+)/i,
] as const;

function isHtmlLike(bytes: Uint8Array, fileName?: string): boolean {
  const ext = fileName?.split('.').pop()?.toLowerCase();
  if (ext === 'html' || ext === 'htm' || ext === 'xhtml') {
    return true;
  }
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 256)));
  return /^\s*(<!doctype\s+html|<html[\s>])/i.test(head);
}

export function normalizeCharsetLabel(raw: string): string | undefined {
  const normalized = raw.trim().toLowerCase().replace(/_/g, '-');
  if (!normalized) {
    return undefined;
  }
  if (normalized === 'utf8' || normalized === 'utf-8') {
    return 'utf-8';
  }
  if (
    normalized === 'shift-jis' ||
    normalized === 'sjis' ||
    normalized === 'cp932' ||
    normalized === 'windows-31j' ||
    normalized === 'x-sjis'
  ) {
    return 'shift_jis';
  }
  if (normalized === 'euc-jp' || normalized === 'eucjp') {
    return 'euc-jp';
  }
  if (normalized === 'iso-2022-jp' || normalized === 'iso2022-jp') {
    return 'iso-2022-jp';
  }
  if (normalized === 'windows-1252' || normalized === 'cp1252') {
    return 'windows-1252';
  }
  return normalized;
}

function detectBom(bytes: Uint8Array): { label: string; offset: number } | undefined {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { label: 'utf-8', offset: 3 };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { label: 'utf-16le', offset: 2 };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { label: 'utf-16be', offset: 2 };
  }
  return undefined;
}

export function parseCharsetFromHtmlHead(bytes: Uint8Array): string | undefined {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 8192)));
  for (const pattern of HTML_CHARSET_PATTERNS) {
    const match = head.match(pattern);
    if (match?.[1]) {
      return normalizeCharsetLabel(match[1]);
    }
  }
  return undefined;
}

export function scoreDecodedTextQuality(text: string): number {
  if (text.length === 0) {
    return -1000;
  }
  let score = 0;
  const replacementCount = (text.match(/\uFFFD/g) || []).length;
  score -= replacementCount * 20;

  let badControl = 0;
  for (const char of text) {
    const code = char.charCodeAt(0);
    if (code < 32 && code !== 9 && code !== 10 && code !== 13) {
      badControl += 1;
    }
  }
  score -= badControl * 10;

  const cjkCount = (text.match(/[\u3000-\u9fff\uf900-\ufaff]/g) || []).length;
  score += Math.min(cjkCount, 50);

  return score;
}

function tryDecode(bytes: Uint8Array, label: string): string | undefined {
  try {
    return new TextDecoder(label, { fatal: false }).decode(bytes);
  } catch {
    return undefined;
  }
}

function pickBestLabel(bytes: Uint8Array, labels: readonly string[]): string {
  let bestText = '';
  let bestScore = -Infinity;

  for (const label of labels) {
    const decoded = tryDecode(bytes, label);
    if (decoded === undefined) {
      continue;
    }
    const score = scoreDecodedTextQuality(decoded);
    if (score > bestScore) {
      bestScore = score;
      bestText = decoded;
    }
  }

  return bestText;
}

function isValidUtf8(bytes: Uint8Array): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

export function decodeTextBytesToUtf8(bytes: Uint8Array, options: DecodeTextBytesOptions = {}): string {
  if (bytes.length === 0) {
    return '';
  }

  const bom = detectBom(bytes);
  const body = bom ? bytes.subarray(bom.offset) : bytes;

  if (bom) {
    const fromBom = tryDecode(body, bom.label);
    if (fromBom !== undefined) {
      return fromBom;
    }
  }

  const preferHtmlMeta = options.preferHtmlMeta ?? isHtmlLike(body, options.fileName);
  const validUtf8 = isValidUtf8(body);

  if (preferHtmlMeta) {
    const metaLabel = parseCharsetFromHtmlHead(body);
    if (metaLabel && metaLabel !== 'utf-8') {
      const fromMeta = tryDecode(body, metaLabel);
      if (fromMeta !== undefined && scoreDecodedTextQuality(fromMeta) > -50) {
        return fromMeta;
      }
    }
  }

  if (validUtf8) {
    const fromUtf8 = tryDecode(body, 'utf-8');
    if (fromUtf8 !== undefined) {
      return fromUtf8;
    }
  }

  if (preferHtmlMeta) {
    const metaLabel = parseCharsetFromHtmlHead(body);
    if (metaLabel === 'utf-8') {
      const fromMeta = tryDecode(body, 'utf-8');
      if (fromMeta !== undefined) {
        return fromMeta;
      }
    }
  }

  return pickBestLabel(body, FALLBACK_LABELS);
}

export async function readFileAsUtf8Text(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  return decodeTextBytesToUtf8(new Uint8Array(buffer), { fileName: file.name });
}

export async function decodeResponseBodyAsUtf8Text(
  response: Response,
  fileName?: string,
): Promise<string> {
  const buffer = await response.arrayBuffer();
  return decodeTextBytesToUtf8(new Uint8Array(buffer), { fileName });
}
