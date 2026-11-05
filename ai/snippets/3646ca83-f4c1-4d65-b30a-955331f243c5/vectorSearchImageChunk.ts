/**
 * Nova IMAGE チャンク判定（Functions が meta.isImage / `[IMAGE]` ラベルで保存）。
 */

const IMAGE_PLACEHOLDER_RE = /^\[IMAGE\](?:\s|$)/i;

export function isImagePlaceholderText(text: string | undefined | null): boolean {
  const t = (text ?? '').trim();
  if (!t) return true;
  return IMAGE_PLACEHOLDER_RE.test(t);
}

/** 参考箇所本文として出す価値があるか（空・IMAGE プレースホルダのみは false） */
export function hasMeaningfulReferenceExcerptText(
  text: string | undefined | null
): boolean {
  const t = (text ?? '').trim();
  if (!t) return false;
  return !IMAGE_PLACEHOLDER_RE.test(t);
}

export function isImageVectorChunkMeta(meta: {
  isImage?: boolean;
  text?: string;
  imageMimeType?: string;
} | null | undefined): boolean {
  if (!meta) return false;
  if (meta.isImage === true) return true;
  if (typeof meta.imageMimeType === 'string' && meta.imageMimeType.startsWith('image/')) {
    return true;
  }
  return isImagePlaceholderText(meta.text) && IMAGE_PLACEHOLDER_RE.test((meta.text ?? '').trim());
}
