import { LineApiError, pushText, splitLineText, type LineFetch } from './lineBot';

export type LineRetryJob = { to: string; text: string; retryKey: string; firstAttemptAt: number };
export type LinePushAcceptance = { status: 'accepted'; attempts: number }
  | { status: 'already-accepted'; attempts: number; acceptedRequestId: string };

/** 同一の永続化済みジョブを、LINE の Retry Key が有効な期間内に最大 3 回送る。 */
export async function sendLinePushWithRetry(job: LineRetryJob, token: string, o: {
  fetchImpl?: LineFetch; now?: () => number; sleep?: (ms: number) => Promise<void>;
} = {}): Promise<LinePushAcceptance> {
  const { to, text, retryKey, firstAttemptAt } = job;
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(retryKey) || !Number.isSafeInteger(firstAttemptAt)) {
    throw new TypeError('a persisted retry key and firstAttemptAt are required');
  }
  if (typeof to !== 'string' || !to || !token || typeof text !== 'string' || !text || text.length > 25_000 || splitLineText(text).length > 5) {
    throw new RangeError('recipient, token and up to five LINE text messages are required');
  }
  const now = o.now ?? Date.now;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const f: LineFetch = o.fetchImpl ?? ((url, init) => fetch(url, {
    ...init, redirect: 'error', signal: AbortSignal.timeout(10_000),
  }));
  for (let attempts = 1; ; attempts++) {
    const age = now() - firstAttemptAt;
    if (!Number.isFinite(age) || age < 0 || age >= 86_400_000) throw new RangeError('LINE retry window has expired or is invalid');
    try {
      await pushText(to, text, token, { f, retryKey });
      return { status: 'accepted', attempts };
    } catch (error) {
      if (error instanceof LineApiError && error.status === 409 && error.acceptedRequestId) {
        return { status: 'already-accepted', attempts, acceptedRequestId: error.acceptedRequestId };
      }
      const transient = error instanceof LineApiError ? error.status >= 500 && error.status <= 599
        : error instanceof TypeError || (error instanceof Error && error.name === 'TimeoutError');
      if (!transient || attempts === 3) throw error;
      await sleep(100 * 2 ** (attempts - 1));
    }
  }
}
