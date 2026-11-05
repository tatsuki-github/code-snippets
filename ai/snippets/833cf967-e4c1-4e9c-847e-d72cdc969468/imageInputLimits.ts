import type { GeneratedImageItem } from './imageBatch';

/** Common limits for image input nodes (LLM / image generation / vision downstream). */
export const IMAGE_INPUT_LIMITS = {
  maxImages: 16,
  maxImageSizeMB: 5,
  maxTotalSizeMB: 50,
} as const;

export const IMAGE_INPUT_MAX_BYTES = IMAGE_INPUT_LIMITS.maxImageSizeMB * 1024 * 1024;
export const IMAGE_INPUT_MAX_TOTAL_BYTES = IMAGE_INPUT_LIMITS.maxTotalSizeMB * 1024 * 1024;

export const IMAGE_INPUT_VALID_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
] as const;

export function estimateDataUrlSizeBytes(dataUrl: string): number {
  const commaIndex = dataUrl.indexOf(',');
  const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function getImagesTotalSizeBytes(images: GeneratedImageItem[]): number {
  return images.reduce((sum, image) => sum + estimateDataUrlSizeBytes(image.imageData), 0);
}

export function validateImageInputFile(file: File): { isValid: boolean; error?: string } {
  if (!IMAGE_INPUT_VALID_TYPES.includes(file.type as (typeof IMAGE_INPUT_VALID_TYPES)[number])) {
    return {
      isValid: false,
      error: 'サポートされていない画像形式です（JPEG, PNG, GIF, WEBPのみ）',
    };
  }

  if (file.size > IMAGE_INPUT_MAX_BYTES) {
    return {
      isValid: false,
      error: `ファイルサイズが大きすぎます（最大${IMAGE_INPUT_LIMITS.maxImageSizeMB}MB）。現在: ${(file.size / (1024 * 1024)).toFixed(2)}MB`,
    };
  }

  return { isValid: true };
}

export function validateImageInputBlobSize(
  sizeBytes: number,
): { isValid: boolean; error?: string } {
  if (sizeBytes > IMAGE_INPUT_MAX_BYTES) {
    return {
      isValid: false,
      error: `ファイルサイズが大きすぎます（最大${IMAGE_INPUT_LIMITS.maxImageSizeMB}MB）。現在: ${(sizeBytes / (1024 * 1024)).toFixed(2)}MB`,
    };
  }
  return { isValid: true };
}

export function validateImageInputCount(
  currentCount: number,
  addingCount: number,
): { isValid: boolean; error?: string; allowedCount: number } {
  const remaining = IMAGE_INPUT_LIMITS.maxImages - currentCount;
  if (remaining <= 0) {
    return {
      isValid: false,
      allowedCount: 0,
      error: `画像は最大${IMAGE_INPUT_LIMITS.maxImages}枚までです。`,
    };
  }

  if (addingCount > remaining) {
    return {
      isValid: false,
      allowedCount: remaining,
      error: `画像は最大${IMAGE_INPUT_LIMITS.maxImages}枚までです。あと${remaining}枚追加できます。`,
    };
  }

  return { isValid: true, allowedCount: addingCount };
}

export function validateImageInputTotalSize(
  existingImages: GeneratedImageItem[],
  additionalSizesBytes: number[],
): { isValid: boolean; error?: string } {
  const currentTotal = getImagesTotalSizeBytes(existingImages);
  const additionalTotal = additionalSizesBytes.reduce((sum, size) => sum + size, 0);
  const nextTotal = currentTotal + additionalTotal;

  if (nextTotal > IMAGE_INPUT_MAX_TOTAL_BYTES) {
    const currentMB = (currentTotal / (1024 * 1024)).toFixed(1);
    const nextMB = (nextTotal / (1024 * 1024)).toFixed(1);
    return {
      isValid: false,
      error: `画像の合計サイズが上限（${IMAGE_INPUT_LIMITS.maxTotalSizeMB}MB）を超えます。現在: ${currentMB}MB → 追加後: ${nextMB}MB`,
    };
  }

  return { isValid: true };
}

export function imageInputLimitsSummary(): string {
  return `最大${IMAGE_INPUT_LIMITS.maxImages}枚・1枚${IMAGE_INPUT_LIMITS.maxImageSizeMB}MB・合計${IMAGE_INPUT_LIMITS.maxTotalSizeMB}MB`;
}

export function formatImagesTotalSize(images: GeneratedImageItem[]): string {
  const totalMB = getImagesTotalSizeBytes(images) / (1024 * 1024);
  const formatted = totalMB < 10 ? totalMB.toFixed(1) : Math.round(totalMB).toString();
  return `${formatted} / ${IMAGE_INPUT_LIMITS.maxTotalSizeMB} MB`;
}
