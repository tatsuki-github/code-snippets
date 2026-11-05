/**
 * MIME ↔ Nova image format helpers.
 */

export type NovaImageFormat = 'png' | 'jpeg' | 'gif' | 'webp';
export type NovaImageDetailLevel = 'STANDARD_IMAGE' | 'DOCUMENT_IMAGE';

const MIME_TO_FORMAT: Readonly<Record<string, NovaImageFormat>> = Object.freeze({
  'image/png': 'png',
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/gif': 'gif',
  'image/webp': 'webp',
});

const FORMAT_TO_MIME: Readonly<Record<NovaImageFormat, string>> = Object.freeze({
  png: 'image/png',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
});

export function normalizeImageMimeType(
  mimeType?: string,
  imageBase64 = ''
): string {
  const trimmed = (mimeType ?? '').trim().toLowerCase();
  if (trimmed && MIME_TO_FORMAT[trimmed]) {
    return trimmed === 'image/jpg' ? 'image/jpeg' : trimmed;
  }

  if (imageBase64.startsWith('/9j/')) return 'image/jpeg';
  if (imageBase64.startsWith('iVBORw0KGgo')) return 'image/png';
  if (imageBase64.startsWith('R0lGODdh') || imageBase64.startsWith('R0lGODlh')) {
    return 'image/gif';
  }
  if (imageBase64.startsWith('UklGR')) return 'image/webp';

  if (trimmed) {
    throw new Error(
      `Unsupported image MIME type for Nova Embeddings: ${mimeType}. Use png/jpeg/gif/webp.`
    );
  }
  throw new Error(
    'Unable to resolve image MIME type for Nova Embeddings (empty mime and unknown base64 header)'
  );
}

export function mimeTypeToNovaFormat(
  mimeType?: string,
  imageBase64 = ''
): NovaImageFormat {
  const normalized = normalizeImageMimeType(mimeType, imageBase64);
  return MIME_TO_FORMAT[normalized];
}

export function novaFormatToMimeType(format: NovaImageFormat | string): string {
  const mime = FORMAT_TO_MIME[format as NovaImageFormat];
  if (!mime) {
    throw new Error(`Unknown Nova image format: ${format}`);
  }
  return mime;
}

export function stripDataUrlPrefix(imageBase64: string): string {
  const value = imageBase64 ?? '';
  const marker = ';base64,';
  const index = value.indexOf(marker);
  if (index >= 0) {
    return value.slice(index + marker.length);
  }
  return value;
}
