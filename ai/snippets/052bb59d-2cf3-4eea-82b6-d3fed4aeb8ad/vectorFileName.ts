/** ベクトルストアファイル名の検証・正規化（frontend/src/utils/vectorFileName.ts と同期必須） */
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
