export const AUDIO_SUPPORTED_EXTENSIONS = [
  '.mp3',
  '.wav',
  '.wave',
  '.ogg',
  '.m4a',
  '.aac',
  '.flac',
] as const;

const ALLOWED_MIME_PREFIXES = ['audio/'] as const;

const EXTENSION_TO_MIME: Record<string, string[]> = {
  mp3: ['audio/mpeg', 'audio/mp3'],
  wav: ['audio/wav', 'audio/wave', 'audio/x-wav'],
  wave: ['audio/wav', 'audio/wave', 'audio/x-wav'],
  ogg: ['audio/ogg'],
  m4a: ['audio/m4a', 'audio/x-m4a', 'audio/mp4'],
  aac: ['audio/aac'],
  flac: ['audio/flac', 'audio/x-flac'],
};

export type AudioUploadValidation = {
  valid: boolean;
  error?: string;
};

function getExtension(fileName: string): string | null {
  const parts = fileName.split('.');
  if (parts.length < 2) return null;
  return parts.pop()?.toLowerCase() ?? null;
}

function isAllowedExtension(extension: string): boolean {
  return AUDIO_SUPPORTED_EXTENSIONS.some((ext) => ext === `.${extension}`);
}

function isAllowedMime(mimeType: string, extension: string): boolean {
  if (!mimeType) return false;
  const normalized = mimeType.toLowerCase();
  if (!ALLOWED_MIME_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return false;
  }
  const allowedForExt = EXTENSION_TO_MIME[extension];
  if (!allowedForExt) {
    return normalized.startsWith('audio/');
  }
  return allowedForExt.includes(normalized);
}

export function validateAudioUpload(fileName: string, mimeType: string): AudioUploadValidation {
  const extension = getExtension(fileName);
  if (!extension || !isAllowedExtension(extension)) {
    return {
      valid: false,
      error: 'サポートされていない音声ファイル形式です',
    };
  }

  if (!isAllowedMime(mimeType, extension)) {
    return {
      valid: false,
      error: '音声ファイルの MIME タイプが不正です',
    };
  }

  return { valid: true };
}
