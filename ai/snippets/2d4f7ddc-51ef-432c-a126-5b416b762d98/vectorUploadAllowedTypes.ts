/**
 * ベクトルアップロード許可拡張子・MIME（multer と共有）
 */

export const VECTOR_UPLOAD_ALLOWED_MIME_TYPES: readonly string[] = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-powerpoint',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/bmp',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/xml',
  'text/html',
  'text/typescript',
  'text/javascript',
  'text/x-python',
  'text/x-java-source',
  'text/x-c',
  'text/x-c++',
  'text/x-csharp',
  'text/x-go',
  'text/x-rust',
  'text/x-ruby',
  'text/x-php',
  'text/x-swift',
  'text/x-kotlin',
  'text/x-scala',
  'text/x-shellscript',
  'text/x-powershell',
  'text/x-msdos-batch',
  'text/yaml',
  'text/x-toml',
  'text/x-ini',
  'text/css',
  'text/x-tex',
  'text/x-scss',
  'text/x-sass',
  'text/x-less',
  'text/x-diff',
  'text/x-sql',
];

export const VECTOR_UPLOAD_ALLOWED_EXTENSIONS: readonly string[] = [
  '.pdf', '.docx', '.doc', '.xlsx', '.xls', '.pptx', '.ppt',
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp',
  '.txt', '.md', '.csv', '.json', '.xml', '.html',
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.pyw', '.pyi', '.java', '.c', '.cpp', '.cc', '.cxx', '.h', '.hpp', '.hxx',
  '.cs', '.go', '.rs', '.rb', '.php', '.phtml', '.swift', '.kt', '.kts', '.scala',
  '.sh', '.bash', '.zsh', '.fish', '.ps1', '.psm1', '.psd1', '.bat', '.cmd',
  '.yaml', '.yml', '.toml', '.ini', '.conf', '.config', '.env',
  '.css', '.scss', '.sass', '.less', '.tex', '.log', '.diff', '.patch', '.sql',
];

export function isAllowedVectorUploadFileName(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  if (!lower || lower.includes('/') || lower.includes('\\') || lower.includes('..')) {
    return false;
  }
  return VECTOR_UPLOAD_ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function isAllowedVectorUploadMimeType(mimeType: string | undefined | null): boolean {
  if (!mimeType || !mimeType.trim()) return false;
  return VECTOR_UPLOAD_ALLOWED_MIME_TYPES.includes(mimeType.trim().toLowerCase());
}

/**
 * パス区切りのないファイル名であり、かつ MIME または拡張子が許可されていれば true。
 * MIME が空のときは拡張子のみで判定する。
 */
export function isAllowedVectorUploadFile(params: {
  fileName: string;
  mimeType?: string | null;
}): boolean {
  const name = params.fileName.trim();
  if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) {
    return false;
  }
  if (isAllowedVectorUploadMimeType(params.mimeType)) {
    return true;
  }
  return isAllowedVectorUploadFileName(name);
}
