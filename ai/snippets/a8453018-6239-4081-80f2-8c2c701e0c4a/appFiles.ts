/**
 * 添付ファイルの検査（appRuntime が使う）。拡張子の許可リスト・先頭バイトの照合・ファイル名の無害化・ダウンロード用のヘッダー。
 * クライアントが申告した Content-Type は信用せず、拡張子から決めた型だけを返す。HTML・SVG・スクリプトは許可しない（配信すると XSS になるため）。
 */
export type FileKind = 'pdf' | 'png' | 'jpg' | 'gif' | 'webp' | 'zip' | 'text';
export const FILE_TYPES: Record<string, { mime: string; kind: FileKind }> = {
  pdf: { mime: 'application/pdf', kind: 'pdf' },
  png: { mime: 'image/png', kind: 'png' },
  jpg: { mime: 'image/jpeg', kind: 'jpg' },
  jpeg: { mime: 'image/jpeg', kind: 'jpg' },
  gif: { mime: 'image/gif', kind: 'gif' },
  webp: { mime: 'image/webp', kind: 'webp' },
  txt: { mime: 'text/plain; charset=utf-8', kind: 'text' },
  csv: { mime: 'text/csv; charset=utf-8', kind: 'text' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'zip' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', kind: 'zip' },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', kind: 'zip' },
  zip: { mime: 'application/zip', kind: 'zip' },
};
export const DEFAULT_EXTENSIONS: readonly string[] = ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'txt', 'csv', 'docx', 'xlsx', 'pptx'];

export const extensionOf = (name: string) => (/\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1] ?? '').toLowerCase();

/** ファイル名からパス・制御文字・向きを変える文字を除く。拡張子がない・空になるときは null。 */
export function safeFilename(raw: string): string | null {
  let n = String(raw).normalize('NFC').split(/[\\/]/).pop() ?? '';
  n = n.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/["<>:*?|]/g, '_').trim().replace(/^\.+/, '');
  if ([...n].length > 120) {
    const ext = extensionOf(n);
    n = `${[...n].slice(0, 110 - ext.length).join('')}.${ext}`;
  }
  return n && extensionOf(n) ? n : null;
}

const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);
/** 拡張子の許可と、先頭バイトが拡張子と合っているかを検査する。 */
export function checkFile(name: string, bytes: Uint8Array, allowed: readonly string[]): { ok: true; mime: string } | { ok: false; error: string } {
  const ext = extensionOf(name);
  const type = FILE_TYPES[ext];
  if (!type || !allowed.includes(ext)) return { ok: false, error: `この種類のファイルは添付できません（許可: ${allowed.join(' / ')}）` };
  if (bytes.length === 0) return { ok: false, error: '空のファイルは添付できません' };
  const good =
    type.kind === 'pdf' ? starts(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])
    : type.kind === 'png' ? starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    : type.kind === 'jpg' ? starts(bytes, [0xff, 0xd8, 0xff])
    : type.kind === 'gif' ? starts(bytes, [0x47, 0x49, 0x46, 0x38])
    : type.kind === 'webp' ? starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8)
    : type.kind === 'zip' ? starts(bytes, [0x50, 0x4b, 0x03, 0x04])
    : (() => {
        if (bytes.includes(0)) return false;
        try {
          new TextDecoder('utf-8', { fatal: true }).decode(bytes);
          return true;
        } catch {
          return false;
        }
      })();
  return good ? { ok: true, mime: type.mime } : { ok: false, error: 'ファイルの中身が拡張子と一致しません' };
}

/** ダウンロード用の Content-Disposition（常に attachment。日本語名は filename* で渡す）。 */
export function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}
