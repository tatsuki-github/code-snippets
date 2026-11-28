/**
 * 生成 AI のモデル切り替え（フォールバック）。主モデルが 429・5xx・タイムアウトのとき、次のモデルへ回す。
 * 続けて失敗したモデルは一定時間（クールダウン）飛ばす。特定の SDK に依存せず、呼び出しは関数で渡す。
 */
export type ModelCall<T> = (model: string, signal: AbortSignal) => Promise<T>;
export type FallbackOptions = {
  /** 優先順のモデル名 */
  models: string[];
  /** 1 回の呼び出しのタイムアウト（ms）。既定 30 秒 */
  timeoutMs?: number;
  /** 失敗が続いたモデルを飛ばす時間（ms）。既定 60 秒 */
  cooldownMs?: number;
  /** この回数続けて失敗したらクールダウン。既定 2 */
  failuresBeforeCooldown?: number;
  /** 次のモデルへ回してよい失敗か。既定は retryableError（429・5xx・タイムアウト・接続エラー） */
  isRetryable?: (error: unknown) => boolean;
  now?: () => number;
};
export class AllModelsFailedError extends Error {
  constructor(readonly attempts: { model: string; error: unknown }[]) {
    super(`すべてのモデルが失敗しました: ${attempts.map((a) => a.model).join(', ')}`);
  }
}

/** HTTP ステータスを持つエラー（SDK のエラーは status / statusCode を持つことが多い）の判定 */
export function retryableError(error: unknown): boolean {
  const e = error as { status?: number; statusCode?: number; name?: string; code?: string };
  const status = e?.status ?? e?.statusCode;
  if (typeof status === 'number') return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
  if (e?.name === 'AbortError' || e?.name === 'TimeoutError') return true;
  return typeof e?.code === 'string' && ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EAI_AGAIN', 'UND_ERR_SOCKET'].includes(e.code);
}

export class ModelFallback {
  private readonly failures = new Map<string, { count: number; until: number }>();
  constructor(private readonly o: FallbackOptions) {
    if (!o.models.length) throw new Error('models が空です');
  }
  /** 今クールダウン中のモデル */
  coolingDown(): string[] {
    const t = (this.o.now ?? Date.now)();
    return this.o.models.filter((m) => (this.failures.get(m)?.until ?? 0) > t);
  }
  async run<T>(call: ModelCall<T>): Promise<{ value: T; model: string; attempts: { model: string; error: unknown }[] }> {
    const now = this.o.now ?? Date.now;
    const isRetryable = this.o.isRetryable ?? retryableError;
    const attempts: { model: string; error: unknown }[] = [];
    // クールダウン中を後ろへ回す（全部がクールダウン中でも、順に試して復帰を確かめる）
    const cooling = new Set(this.coolingDown());
    const order = [...this.o.models.filter((m) => !cooling.has(m)), ...this.o.models.filter((m) => cooling.has(m))];
    for (const model of order) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), this.o.timeoutMs ?? 30_000);
      try {
        const value = await call(model, ctl.signal);
        this.failures.delete(model);
        return { value, model, attempts };
      } catch (error) {
        const timedOut = ctl.signal.aborted;
        const err = timedOut ? Object.assign(new Error('timeout'), { name: 'TimeoutError' }) : error;
        attempts.push({ model, error: err });
        if (!isRetryable(err)) throw error; // 入力の誤り（400・401 など）は他のモデルでも同じなので打ち切る
        const f = this.failures.get(model) ?? { count: 0, until: 0 };
        f.count++;
        if (f.count >= (this.o.failuresBeforeCooldown ?? 2)) f.until = now() + (this.o.cooldownMs ?? 60_000);
        this.failures.set(model, f);
      } finally {
        clearTimeout(timer);
      }
    }
    throw new AllModelsFailedError(attempts);
  }
}
