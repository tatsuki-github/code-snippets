import type { Request, Response } from 'express';

export type SseSession = {
  sendEvent: (event: string, data: unknown) => void;
  sendComment: (comment?: string) => void;
  close: () => void;
  /** True after client disconnect or close(). */
  isClosed: () => boolean;
  startHeartbeat: (intervalMs?: number) => void;
  stopHeartbeat: () => void;
};

export function wantsSse(req: Request): boolean {
  const body = req.body as { stream?: unknown } | undefined;
  if (body?.stream === true || body?.stream === 'true' || body?.stream === 1) return true;
  const accept = String(req.headers.accept ?? '');
  return accept.includes('text/event-stream');
}

/**
 * Open an SSE response. Call after validation so 4xx can still return JSON.
 * Disables socket timeout and nginx/proxy buffering where possible.
 */
export function openSse(req: Request, res: Response): SseSession {
  let closed = false;
  let heartbeatTimer: ReturnType<typeof setInterval> | undefined;

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  // Flush headers immediately so proxies see an open stream.
  if (typeof (res as Response & { flushHeaders?: () => void }).flushHeaders === 'function') {
    (res as Response & { flushHeaders: () => void }).flushHeaders();
  }

  req.socket?.setTimeout?.(0);
  res.socket?.setTimeout?.(0);

  const markClosed = () => {
    closed = true;
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = undefined;
    }
  };

  req.on('close', markClosed);

  const sendRaw = (chunk: string) => {
    if (closed || res.writableEnded) return;
    try {
      res.write(chunk);
    } catch {
      markClosed();
    }
  };

  return {
    sendEvent: (event: string, data: unknown) => {
      const payload = typeof data === 'string' ? data : JSON.stringify(data);
      sendRaw(`event: ${event}\ndata: ${payload}\n\n`);
    },
    sendComment: (comment = 'keepalive') => {
      sendRaw(`: ${comment}\n\n`);
    },
    close: () => {
      markClosed();
      if (!res.writableEnded) {
        try {
          res.end();
        } catch {
          // ignore
        }
      }
    },
    isClosed: () => closed || res.writableEnded,
    startHeartbeat: (intervalMs = 15_000) => {
      if (heartbeatTimer) return;
      heartbeatTimer = setInterval(() => {
        if (closed) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = undefined;
          return;
        }
        sendRaw(`: keepalive ${Date.now()}\n\n`);
      }, intervalMs);
      heartbeatTimer.unref?.();
    },
    stopHeartbeat: () => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = undefined;
      }
    },
  };
}
