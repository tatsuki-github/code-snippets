/** お問い合わせフォームで添付可能な MIME タイプ */
export const CONTACT_ATTACHMENT_ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/html',
] as const;

/** ファイル入力の accept 属性 */
export const CONTACT_ATTACHMENT_ACCEPT =
  '.jpg,.jpeg,.png,.gif,.pdf,.txt,.html';

/** 対応ファイル一覧の表示用ラベル */
export const CONTACT_ATTACHMENT_SUPPORTED_LABEL =
  'PNG/JPEG/GIF形式の画像、PDF、テキストファイル、HTMLファイル';

/** 非対応形式選択時のエラーメッセージ */
export const CONTACT_ATTACHMENT_UNSUPPORTED_MESSAGE =
  'PNG/JPEG/GIF形式の画像、PDF、テキストファイル、HTMLファイルのみ選択できます。';

const EXTENSION_TO_MIME: Readonly<Record<string, string>> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.html': 'text/html',
};

function extensionFromFileName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0) return '';
  return fileName.slice(dot).toLowerCase();
}

/** ブラウザが空の type を返す場合に拡張子から MIME を補完する */
export function resolveContactAttachmentMimeType(file: File): string {
  if (file.type) return file.type;
  const ext = extensionFromFileName(file.name);
  return EXTENSION_TO_MIME[ext] ?? '';
}

export function isContactAttachmentAllowed(file: File): boolean {
  const mime = resolveContactAttachmentMimeType(file);
  return (
    mime !== '' &&
    (CONTACT_ATTACHMENT_ALLOWED_MIME_TYPES as readonly string[]).includes(mime)
  );
}
