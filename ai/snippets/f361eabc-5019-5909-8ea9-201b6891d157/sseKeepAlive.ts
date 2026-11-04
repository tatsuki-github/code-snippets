import type { Request, Response } from 'express';

/** AFD origin idle（多くは〜60s）より十分短い間隔。Agent Studio と同一。 */
export const SSE_KEEPALIVE_INTERVAL_MS = 25_000;

/** SSE comment row — clients must ignore lines starting with `:`. */
export const SSE_KEEPALIVE_PING = ': ping\n\n';

type ResponseWithFlush = Response & { flushHeaders?: () => void };

/**
 * Set SSE response headers and discourage proxy buffering.
 * Call before the first long await on streaming routes.
 */
export function applySseResponseHeaders(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  const flushable = res as ResponseWithFlush;
  if (typeof flushable.flushHeaders === 'function') {
    flushable.flushHeaders();
  }
}

export type SseKeepAliveHandle = {
  stop: () => void;
};

export type StartSseKeepAliveOptions = {
  intervalMs?: number;
};

/**
 * Periodically write SSE comment pings so AFD/proxies do not idle-timeout
 * during long non-token gaps. Always call stop() in finally.
 */
export function startSseKeepAlive(
  req: Pick<Request, 'on'> & { off?: Request['on']; removeListener?: Request['on'] },
  res: Pick<Response, 'writableEnded' | 'write'>,
  options?: StartSseKeepAliveOptions,
): SseKeepAliveHandle {
  const intervalMs = options?.intervalMs ?? SSE_KEEPALIVE_INTERVAL_MS;
  let stopped = false;
  let keepAlive: ReturnType<typeof setInterval>;
  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    clearInterval(keepAlive);
    if (typeof req.off === 'function') {
      req.off('close', stop);
    } else if (typeof req.removeListener === 'function') {
      req.removeListener('close', stop);
    }
  };

  keepAlive = setInterval(() => {
    if (!res.writableEnded) {
      try {
        res.write(SSE_KEEPALIVE_PING);
      } catch {
        stop();
      }
    }
  }, intervalMs);

  req.on('close', stop);
  return { stop };
}
