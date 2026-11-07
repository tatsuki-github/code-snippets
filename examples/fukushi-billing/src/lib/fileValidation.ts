/** アップロードファイルの検証: 拡張子ではなく中身(マジックバイト)で種別判定、サイズ上限、安全なファイル名/保存キー生成。 */
export type DetectedType = { mime: string; ext: string };

const starts = (b: Uint8Array, sig: (number | null)[], at = 0) => sig.every((v, i) => v === null || b[at + i] === v);
/** 先頭バイトから種別を判定する。判定できなければ null。 */
export function sniffType(b: Uint8Array): DetectedType | null {
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: 'image/png', ext: 'png' };
  if (starts(b, [0xff, 0xd8, 0xff])) return { mime: 'image/jpeg', ext: 'jpg' };
  if (starts(b, [0x47, 0x49, 0x46, 0x38, null, 0x61])) return { mime: 'image/gif', ext: 'gif' };
  if (starts(b, [0x52, 0x49, 0x46, 0x46]) && starts(b, [0x57, 0x45, 0x42, 0x50], 8)) return { mime: 'image/webp', ext: 'webp' };
  if (starts(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { mime: 'application/pdf', ext: 'pdf' };
  if (starts(b, [0x50, 0x4b, 0x03, 0x04])) return { mime: 'application/zip', ext: 'zip' }; // docx/xlsx/pptx も ZIP。拡張子で区別するかファイル内を確認する
  if (starts(b, [0x66, 0x74, 0x79, 0x70], 4)) return { mime: 'video/mp4', ext: 'mp4' };
  return null;
}

export type UploadRules = { maxBytes: number; allowedMimes: readonly string[]; allowedExtensions?: readonly string[] };
export type UploadCheck = { ok: true; type: DetectedType } | { ok: false; reason: 'too_large' | 'empty' | 'unknown_type' | 'type_not_allowed' | 'extension_mismatch' };

/** bytes は先頭 16 バイト以上あれば判定できる（サイズは size で別に渡す）。 */
export function validateUpload(file: { name: string; size: number; head: Uint8Array }, rules: UploadRules): UploadCheck {
  if (file.size <= 0) return { ok: false, reason: 'empty' };
  if (file.size > rules.maxBytes) return { ok: false, reason: 'too_large' };
  const type = sniffType(file.head);
  if (!type) return { ok: false, reason: 'unknown_type' };
  if (!rules.allowedMimes.includes(type.mime)) return { ok: false, reason: 'type_not_allowed' };
  const dot = file.name.lastIndexOf('.');
  const ext = dot < 0 ? '' : file.name.slice(dot + 1).toLowerCase(); // 拡張子のない名前 "png" を拡張子とみなさない
  const allowedExt = rules.allowedExtensions ?? [type.ext, ...(type.ext === 'jpg' ? ['jpeg'] : [])];
  if (!allowedExt.includes(ext)) return { ok: false, reason: 'extension_mismatch' };
  return { ok: true, type };
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
/** 表示・ダウンロード名用に無害化する（パス区切り、制御文字、先頭ドット、Windows 予約名、長さ）。保存先パスには使わず generateStorageKey を使う。 */
export function sanitizeFilename(name: string, maxLength = 100): string {
  let base = name.normalize('NFC').split(/[\\/]/).pop() ?? '';
  base = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_').replace(/^\.+/, '').replace(/[ .]+$/, '');
  const dot = base.lastIndexOf('.');
  let stem = dot > 0 ? base.slice(0, dot) : base;
  let ext = dot > 0 ? base.slice(dot) : '';
  if (WINDOWS_RESERVED.test(stem)) stem = `_${stem}`;
  ext = ext.slice(0, 16);
  stem = [...stem].slice(0, Math.max(1, maxLength - ext.length)).join('');
  return `${stem || 'file'}${ext}`;
}

/** 推測不能な保存キー（元のファイル名を含めない）。例: uploads/2026/05/3f2c...-.png */
export function generateStorageKey(prefix: string, ext: string, now = new Date()): string {
  if (!/^[a-z0-9]{1,8}$/.test(ext)) throw new RangeError('invalid extension');
  const dir = prefix.replace(/^\/+|\/+$/g, '');
  if (!/^[\w-]+(?:\/[\w-]+)*$/.test(dir)) throw new RangeError('invalid prefix'); // ".." や空の区切りで保存先の外へ出ない
  const p = `${dir}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  return `${p}/${crypto.randomUUID()}.${ext}`;
}
