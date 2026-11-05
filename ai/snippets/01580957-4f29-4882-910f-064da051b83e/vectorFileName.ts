export type VectorFileNameValidation =
  | { ok: true; normalized: string }
  | { ok: false; message: string };

export function getFileExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf('.');
  if (lastDot <= 0) return '';
  return fileName.slice(lastDot);
}

export function getFileBaseName(fileName: string): string {
  const ext = getFileExtension(fileName);
  if (!ext) return fileName;
  return fileName.slice(0, fileName.length - ext.length);
}

export function validateVectorFileName(name: string): VectorFileNameValidation {
  const normalized = name.trim();
  if (!normalized) {
    return { ok: false, message: 'ファイル名を入力してください。' };
  }
  if (/[\\/]/.test(normalized)) {
    return { ok: false, message: 'ファイル名にパス区切り文字は使えません。' };
  }
  if (/[\u0000-\u001f]/.test(normalized)) {
    return { ok: false, message: 'ファイル名に使用できない文字が含まれています。' };
  }
  return { ok: true, normalized };
}

export function hasBasenameConflict(
  incomingName: string,
  existingNames: readonly string[],
  excludeName?: string
): boolean {
  const incomingBase = getFileBaseName(incomingName);
  return existingNames.some((existing) => {
    if (excludeName !== undefined && existing === excludeName) return false;
    return getFileBaseName(existing) === incomingBase;
  });
}

/** post-upload: basename のみ編集し、元の拡張子を維持する */
export function buildRenamedFileName(basename: string, originalFullName: string): string {
  const trimmed = basename.trim();
  const ext = getFileExtension(originalFullName);
  return ext ? `${trimmed}${ext}` : trimmed;
}

export function validatePendingUploadBatch(
  displayNames: readonly string[],
  existingStoreFileNames: readonly string[] = []
): VectorFileNameValidation {
  const normalized: string[] = [];
  for (const name of displayNames) {
    const result = validateVectorFileName(name);
    if (!result.ok) return result;
    normalized.push(result.normalized);
  }

  for (let i = 0; i < normalized.length; i++) {
    const othersInBatch = normalized.filter((_, j) => j !== i);
    if (hasBasenameConflict(normalized[i], othersInBatch)) {
      return {
        ok: false,
        message: `「${normalized[i]}」と同じベース名のファイルが複数あります。`,
      };
    }
    if (hasBasenameConflict(normalized[i], existingStoreFileNames)) {
      return {
        ok: false,
        message: `「${normalized[i]}」はストア内の既存ファイルと名前が衝突します。`,
      };
    }
  }

  return { ok: true, normalized: normalized.join('\0') };
}
