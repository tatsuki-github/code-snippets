export const ORIGINAL_FILE_UNAVAILABLE_MESSAGE =
  '原本ファイルが保存されていないため、ページプレビューを表示できません。「参照箇所」タブをご利用ください。';

export class OriginalFileUnavailableError extends Error {
  readonly code = 'ORIGINAL_FILE_UNAVAILABLE' as const;

  constructor(message: string = ORIGINAL_FILE_UNAVAILABLE_MESSAGE) {
    super(message);
    this.name = 'OriginalFileUnavailableError';
  }
}

export function isOriginalFileUnavailableError(error: unknown): error is OriginalFileUnavailableError {
  return error instanceof OriginalFileUnavailableError;
}

export function isBlobNotFoundError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    /not found/i.test(message) ||
    /\(HTTP\s*404\)/i.test(message) ||
    /\bHTTP\s*404\b/i.test(message)
  );
}
