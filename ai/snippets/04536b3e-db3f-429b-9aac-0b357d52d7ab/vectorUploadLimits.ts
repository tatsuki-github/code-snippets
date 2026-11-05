/** ベクトル直送アップロードの容量上限（backend VECTOR_UPLOAD_* 既定と揃える） */
export const VECTOR_UPLOAD_MAX_FILE_BYTES = 50 * 1024 * 1024;
export const VECTOR_UPLOAD_MAX_TOTAL_BYTES = 50 * 1024 * 1024;
/** 直送の実効件数上限（backend DIRECT_MAX_FILES_PER_BATCH と揃える。UI は合計サイズ内で無制限表示） */
export const VECTOR_UPLOAD_DIRECT_MAX_FILES_PER_BATCH = 5000;
export type ClientVectorUploadLimits = {
  maxFileBytes: number;
  maxTotalBytes: number;
  /** null は件数無制限（合計サイズのみ制限） */
  maxFilesPerBatch: number | null;
};

export const DEFAULT_CLIENT_VECTOR_UPLOAD_LIMITS: ClientVectorUploadLimits = {
  maxFileBytes: VECTOR_UPLOAD_MAX_FILE_BYTES,
  maxTotalBytes: VECTOR_UPLOAD_MAX_TOTAL_BYTES,
  maxFilesPerBatch: null,
};

export function parseVectorUploadLimits(
  raw: unknown
): ClientVectorUploadLimits | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const maxFileBytes =
    typeof row.maxFileBytes === 'number' ? row.maxFileBytes : Number.NaN;
  const maxTotalBytes =
    typeof row.maxTotalBytes === 'number' ? row.maxTotalBytes : Number.NaN;
  let maxFilesPerBatch: number | null;
  if (row.maxFilesPerBatch === null) {
    maxFilesPerBatch = null;
  } else if (typeof row.maxFilesPerBatch === 'number') {
    maxFilesPerBatch = row.maxFilesPerBatch;
  } else {
    maxFilesPerBatch = Number.NaN;
  }
  if (
    !Number.isFinite(maxFileBytes) ||
    maxFileBytes <= 0 ||
    !Number.isFinite(maxTotalBytes) ||
    maxTotalBytes <= 0 ||
    (maxFilesPerBatch !== null &&
      (!Number.isFinite(maxFilesPerBatch) || maxFilesPerBatch <= 0))
  ) {
    return null;
  }
  return { maxFileBytes, maxTotalBytes, maxFilesPerBatch };
}

export function validateClientVectorUploadSizes(
  files: Array<{ name: string; size: number }>,
  limits: ClientVectorUploadLimits = DEFAULT_CLIENT_VECTOR_UPLOAD_LIMITS
): { ok: true } | { ok: false; error: string } {
  if (files.length === 0) {
    return { ok: false, error: 'アップロードするファイルがありません' };
  }
  const effectiveMaxFiles =
    limits.maxFilesPerBatch ?? VECTOR_UPLOAD_DIRECT_MAX_FILES_PER_BATCH;
  if (files.length > effectiveMaxFiles) {
    return {
      ok: false,
      error: `一度にアップロードできるファイルは最大${effectiveMaxFiles}件です`,
    };
  }
  for (const file of files) {
    if (!Number.isFinite(file.size) || file.size < 1) {
      return {
        ok: false,
        error:
          file.size === 0
            ? `空のファイルはアップロードできません: ${file.name}`
            : `ファイルサイズが不正です: ${file.name}`,
      };
    }
    if (file.size > limits.maxFileBytes) {
      const maxMb = limits.maxFileBytes / (1024 * 1024);
      return {
        ok: false,
        error: `ファイルサイズ超過: ${file.name} (最大サイズ: ${maxMb}MB)`,
      };
    }
  }
  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (total > limits.maxTotalBytes) {
    const maxMb = limits.maxTotalBytes / (1024 * 1024);
    const totalMb = (total / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: `1回のアップロードは合計${maxMb}MBまでです。選択中の合計は${totalMb}MBです。ファイルを減らすか、複数回に分けてアップロードしてください。`,
    };
  }
  return { ok: true };
}
