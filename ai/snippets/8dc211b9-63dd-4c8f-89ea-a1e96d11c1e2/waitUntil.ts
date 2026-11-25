// 非同期の結果を待つ（E2E・結合テストで「キューが処理されるまで」「メールが届くまで」「行が増えるまで」）。
// 固定の sleep の代わりに使うと、速い環境では速く終わり、遅い環境でも落ちにくい。
// - 条件関数が値を返せば成功（false / undefined / null / 例外は「まだ」）。最後に見た値・例外をタイムアウトのメッセージに入れる
// - 間隔は徐々に延ばせる（backoff）。時計と sleep を差し替えられるので、偽の時計でも試せる
// - AbortSignal で外から止められる

export class WaitTimeoutError extends Error {
  constructor(
    message: string,
    readonly attempts: number,
    readonly lastValue: unknown,
    readonly lastError: unknown,
  ) {
    super(message);
  }
}

export type WaitOptions = {
  timeoutMs?: number;
  intervalMs?: number;
  /** 毎回の間隔に掛ける倍率（1 で一定） */
  backoff?: number;
  maxIntervalMs?: number;
  /** タイムアウト時のメッセージ（何を待っていたか） */
  message?: string;
  signal?: AbortSignal;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const show = (v: unknown) => {
  if (v instanceof Error) return `${v.name}: ${v.message}`;
  try {
    const s = JSON.stringify(v);
    return s === undefined ? String(v) : s.length > 200 ? s.slice(0, 197) + '...' : s;
  } catch {
    return String(v);
  }
};

/** 条件が真の値を返すまで待ち、その値を返す */
export async function waitUntil<T>(cond: () => T | Promise<T>, opts: WaitOptions = {}): Promise<NonNullable<Exclude<T, false>>> {
  const timeout = opts.timeoutMs ?? 5000;
  const now = opts.now ?? (() => Date.now());
  const sleep = opts.sleep ?? defaultSleep;
  let interval = opts.intervalMs ?? 50;
  const start = now();
  let attempts = 0;
  let lastValue: unknown = undefined;
  let lastError: unknown = undefined;
  for (;;) {
    if (opts.signal?.aborted) throw opts.signal.reason ?? new Error('中止された');
    attempts++;
    try {
      const v = await cond();
      lastError = undefined;
      if (v !== false && v !== undefined && v !== null) return v as NonNullable<Exclude<T, false>>;
      lastValue = v;
    } catch (e) {
      lastError = e;
    }
    const elapsed = now() - start;
    if (elapsed >= timeout) {
      const what = opts.message ? `${opts.message} ` : '';
      const last = lastError !== undefined ? `最後の例外: ${show(lastError)}` : `最後の値: ${show(lastValue)}`;
      throw new WaitTimeoutError(`${what}${timeout}ms 待っても条件を満たさなかった（${attempts} 回確認）。${last}`, attempts, lastValue, lastError);
    }
    await sleep(Math.min(interval, timeout - elapsed));
    interval = Math.min(opts.maxIntervalMs ?? Infinity, interval * (opts.backoff ?? 1));
  }
}

/** 一定時間、条件が成り立ち続けることを確かめる（「二重に送られない」「エラーが出ない」など、起きないことのテスト） */
export async function holdsFor(
  cond: () => boolean | Promise<boolean>,
  opts: {
    durationMs?: number;
    intervalMs?: number;
    message?: string;
    now?: () => number;
    sleep?: (ms: number) => Promise<void>;
  } = {},
) {
  const duration = opts.durationMs ?? 500;
  const now = opts.now ?? (() => Date.now());
  const sleep = opts.sleep ?? defaultSleep;
  const start = now();
  let checks = 0;
  for (;;) {
    checks++;
    if (!(await cond())) throw new Error(`${opts.message ? opts.message + ' ' : ''}${now() - start}ms 時点で条件が崩れた（${checks} 回目の確認）`);
    const elapsed = now() - start;
    if (elapsed >= duration) return checks;
    await sleep(Math.min(opts.intervalMs ?? 50, duration - elapsed));
  }
}

/** 値が変わらなくなるまで待つ（件数の増加が止まる・描画が落ち着く） */
export async function waitForStable<T>(
  read: () => T | Promise<T>,
  opts: WaitOptions & {
    stableMs?: number;
    equals?: (a: T, b: T) => boolean;
  } = {},
) {
  const now = opts.now ?? (() => Date.now());
  const eq = opts.equals ?? ((a: T, b: T) => JSON.stringify(a) === JSON.stringify(b));
  let last: T = await read();
  let since = now();
  return waitUntil(
    async () => {
      const v = await read();
      if (!eq(v, last)) {
        last = v;
        since = now();
        return false;
      }
      return now() - since >= (opts.stableMs ?? 300) ? { value: v } : false;
    },
    { ...opts, message: opts.message ?? '値が落ち着くまで' },
  ).then((r) => r.value);
}
