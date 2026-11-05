/** Pause between retries while the API server is not accepting connections. */
export const LOAD_RETRY_MS = 3000;

function errorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object' || !('status' in err)) return undefined;
  const status = (err as { status?: unknown }).status;
  return typeof status === 'number' ? status : undefined;
}

function errorCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object' || !('code' in err)) return undefined;
  const code = (err as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

/**
 * True when the request never reached a running API.
 * Business failures such as a missing extract stay as errors.
 */
export function isRetryableLoadError(err: unknown): boolean {
  const status = errorStatus(err);
  const code = errorCode(err);
  if (code === 'EXTRACT_REQUIRED' || status === 409) return false;
  if (status != null && status >= 400 && status < 500) return false;
  if (status != null && status >= 500) return true;
  if (err instanceof TypeError) return true;
  if (err instanceof Error) {
    const message = err.message.toLowerCase();
    return (
      message.includes('failed to fetch') ||
      message.includes('networkerror') ||
      message.includes('econnrefused')
    );
  }
  return false;
}
