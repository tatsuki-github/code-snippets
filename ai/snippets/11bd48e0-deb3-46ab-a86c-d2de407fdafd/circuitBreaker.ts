/**
 * サーキットブレーカー: 外部 API・DB が落ちている間は呼び出しを止め、時間をおいて少数だけ試して復帰を確かめる。
 *
 * - closed（通常）: 直近 windowMs の呼び出しのうち、件数が minCalls 以上かつ失敗率が failureRate 以上で open にする
 * - open（遮断）: openMs の間は呼び出さずに CircuitOpenError（retryAfterMs 付き）を投げる
 * - half-open（試行）: openMs 経過後、同時に halfOpenMax 件まで試す。successThreshold 回続けて成功で closed、1 回でも失敗で open に戻す
 * - isFailure で「失敗として数える例外」を選べる（4xx の入力エラーで遮断しないため）。timeoutMs を超えた呼び出しは失敗として数える
 * - 時刻は now() で差し替えられる（テスト・複数インスタンスでの共有は呼び出し側で）
 */

export type CircuitState = 'closed' | 'open' | 'half-open';

export class CircuitOpenError extends Error {
  readonly status = 503;
  readonly code = 'circuit_open';
  readonly expose = true;
  constructor(readonly circuit: string, readonly retryAfterMs: number) {
    super(`${circuit} is temporarily unavailable`);
    this.name = 'CircuitOpenError';
  }
}

export class CircuitTimeoutError extends Error {
  constructor(readonly circuit: string, readonly timeoutMs: number) {
    super(`${circuit} timed out after ${timeoutMs}ms`);
    this.name = 'CircuitTimeoutError';
  }
}

export interface CircuitOptions {
  name: string;
  /** 失敗率を数える期間（ms） */
  windowMs?: number;
  /** 判定に必要な最小件数（少数の失敗で遮断しない） */
  minCalls?: number;
  /** 0〜1。これ以上の失敗率で遮断 */
  failureRate?: number;
  /** 遮断を続ける時間（ms） */
  openMs?: number;
  halfOpenMax?: number;
  successThreshold?: number;
  timeoutMs?: number;
  isFailure?: (error: unknown) => boolean;
  onStateChange?: (from: CircuitState, to: CircuitState, name: string) => void;
  now?: () => number;
}

export function createCircuitBreaker(options: CircuitOptions) {
  const {
    name,
    windowMs = 30_000,
    minCalls = 10,
    failureRate = 0.5,
    openMs = 15_000,
    halfOpenMax = 1,
    successThreshold = 2,
    timeoutMs,
    isFailure = () => true,
    onStateChange,
    now = Date.now,
  } = options;
  if (!(failureRate > 0 && failureRate <= 1)) throw new RangeError('failureRate must be in (0, 1]');

  let state: CircuitState = 'closed';
  let openedAt = 0;
  let inFlightTrials = 0;
  let trialSuccesses = 0;
  let calls: { at: number; failed: boolean }[] = [];

  const move = (to: CircuitState) => {
    if (to === state) return;
    const from = state;
    state = to;
    if (to === 'open') openedAt = now();
    if (to !== 'half-open') {
      inFlightTrials = 0;
      trialSuccesses = 0;
    }
    if (to === 'closed') calls = [];
    onStateChange?.(from, to, name);
  };

  const currentState = (): CircuitState => {
    if (state === 'open' && now() - openedAt >= openMs) move('half-open');
    return state;
  };

  const record = (failed: boolean, trial: boolean) => {
    const t = now();
    if (trial) {
      inFlightTrials--;
      if (state !== 'half-open') return; // 試行中に別の試行の失敗で open に戻っていた
      if (failed) return move('open');
      if (++trialSuccesses >= successThreshold) move('closed');
      return;
    }
    if (state !== 'closed') return;
    calls.push({ at: t, failed });
    calls = calls.filter((c) => c.at > t - windowMs);
    const failures = calls.filter((c) => c.failed).length;
    if (calls.length >= minCalls && failures / calls.length >= failureRate) move('open');
  };

  const withTimeout = <T>(p: Promise<T>): Promise<T> => {
    if (!timeoutMs) return p;
    let timer: ReturnType<typeof setTimeout>;
    return Promise.race([p, new Promise<T>((_, reject) => (timer = setTimeout(() => reject(new CircuitTimeoutError(name, timeoutMs)), timeoutMs)))]).finally(() => clearTimeout(timer));
  };

  return {
    get state() {
      return currentState();
    },
    async run<T>(fn: () => Promise<T>): Promise<T> {
      const s = currentState();
      if (s === 'open') throw new CircuitOpenError(name, Math.max(0, openMs - (now() - openedAt)));
      const trial = s === 'half-open';
      if (trial) {
        if (inFlightTrials >= halfOpenMax) throw new CircuitOpenError(name, 0);
        inFlightTrials++;
      }
      try {
        const result = await withTimeout(Promise.resolve().then(fn));
        record(false, trial);
        return result;
      } catch (e) {
        // タイムアウトは必ず失敗。それ以外は isFailure の判定（入力エラーは「成功」として数え、遮断の判断に使わない）
        record(e instanceof CircuitTimeoutError || isFailure(e), trial);
        throw e;
      }
    },
    /** 運用での手動操作（障害対応で強制的に遮断・復帰） */
    forceOpen: () => move('open'),
    reset: () => move('closed'),
    stats: () => {
      const t = now();
      const recent = calls.filter((c) => c.at > t - windowMs);
      return { state: currentState(), calls: recent.length, failures: recent.filter((c) => c.failed).length };
    },
  };
}
