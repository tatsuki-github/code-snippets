/**
 * 同時実行数の制限（バルクヘッド）: 外部 API・重い処理・DB 接続の同時実行を上限内に抑え、あふれた分は待たせるか断る。
 *
 * - 同時実行は maxConcurrent まで。超えた分は待ち行列（maxQueue 件まで）に入り、空き次第 FIFO（priority が高い順）で実行
 * - 待ち行列が満杯なら LimiterRejectedError（status 429）。queueTimeoutMs を超えて待ったら LimiterTimeoutError（status 503）
 * - AbortSignal で待機中の要求を取り消せる（実行が始まった処理は呼び出し側で signal を見て止める）
 * - keyed() でテナント・利用者ごとに別の上限を持てる（1 テナントが全体を使い切らないように）
 */

export class LimiterRejectedError extends Error {
  readonly status = 429;
  readonly code = 'too_many_concurrent_requests';
  readonly expose = true;
  constructor(readonly limiter: string) {
    super(`${limiter}: queue is full`);
    this.name = 'LimiterRejectedError';
  }
}

export class LimiterTimeoutError extends Error {
  readonly status = 503;
  readonly code = 'queue_timeout';
  readonly expose = true;
  constructor(readonly limiter: string, readonly waitedMs: number) {
    super(`${limiter}: waited ${waitedMs}ms for a slot`);
    this.name = 'LimiterTimeoutError';
  }
}

export interface LimiterOptions {
  name?: string;
  maxConcurrent: number;
  maxQueue?: number;
  queueTimeoutMs?: number;
}

interface Waiter {
  priority: number;
  seq: number;
  start: () => void;
  fail: (e: unknown) => void;
}

export function createLimiter({ name = 'limiter', maxConcurrent, maxQueue = Infinity, queueTimeoutMs }: LimiterOptions) {
  if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1) throw new RangeError('maxConcurrent must be a positive integer');
  let active = 0;
  let seq = 0;
  const queue: Waiter[] = [];

  const next = () => {
    while (active < maxConcurrent && queue.length) {
      // priority の高い順、同じなら到着順
      let best = 0;
      for (let i = 1; i < queue.length; i++) {
        const a = queue[i]!;
        const b = queue[best]!;
        if (a.priority > b.priority || (a.priority === b.priority && a.seq < b.seq)) best = i;
      }
      const [w] = queue.splice(best, 1);
      active++;
      w!.start();
    }
  };

  const acquire = (priority: number, signal?: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      if (active < maxConcurrent && queue.length === 0) {
        active++;
        return resolve();
      }
      if (queue.length >= maxQueue) return reject(new LimiterRejectedError(name));
      const startedWaiting = Date.now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const cleanup = () => {
        if (timer) clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      };
      const remove = () => {
        const i = queue.indexOf(waiter);
        if (i !== -1) queue.splice(i, 1);
      };
      const onAbort = () => {
        remove();
        cleanup();
        reject(signal!.reason ?? new DOMException('Aborted', 'AbortError'));
      };
      const waiter: Waiter = {
        priority,
        seq: seq++,
        start: () => {
          cleanup();
          resolve();
        },
        fail: reject,
      };
      queue.push(waiter);
      signal?.addEventListener('abort', onAbort, { once: true });
      if (queueTimeoutMs !== undefined)
        timer = setTimeout(() => {
          remove();
          cleanup();
          reject(new LimiterTimeoutError(name, Date.now() - startedWaiting));
        }, queueTimeoutMs);
    });

  const release = () => {
    active--;
    next();
  };

  return {
    async run<T>(fn: () => Promise<T> | T, opts: { priority?: number; signal?: AbortSignal } = {}): Promise<T> {
      await acquire(opts.priority ?? 0, opts.signal);
      try {
        return await fn();
      } finally {
        release();
      }
    },
    stats: () => ({ active, queued: queue.length, maxConcurrent }),
  };
}

/** キー（テナント ID など）ごとに別の limiter を持つ。使われなくなったキーは自動で捨てる */
export function keyed(options: Omit<LimiterOptions, 'name'> & { name?: string }) {
  const limiters = new Map<string, { limiter: ReturnType<typeof createLimiter>; users: number }>();
  return {
    async run<T>(key: string, fn: () => Promise<T> | T, opts?: { priority?: number; signal?: AbortSignal }): Promise<T> {
      let entry = limiters.get(key);
      if (!entry) limiters.set(key, (entry = { limiter: createLimiter({ ...options, name: `${options.name ?? 'limiter'}:${key}` }), users: 0 }));
      entry.users++;
      try {
        return await entry.limiter.run(fn, opts);
      } finally {
        if (--entry.users === 0) limiters.delete(key);
      }
    },
    size: () => limiters.size,
  };
}
