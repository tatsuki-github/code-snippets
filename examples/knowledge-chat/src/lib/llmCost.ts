/** LLM の利用量(トークン)から費用を計算し、予算超過を防ぐ。単価は変更されるため、必ず自分で最新の料金表を渡す（このファイルに固定値は持たない）。 */
export type Usage = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number };
/** 100 万トークンあたりの単価（任意の通貨）。キャッシュ書き込み/読み取りは省略すると入力単価として計算する。 */
export type Pricing = { inputPerMTok: number; outputPerMTok: number; cacheWritePerMTok?: number; cacheReadPerMTok?: number };

export function computeCost(usage: Usage, p: Pricing): number {
  const per = (tokens: number | undefined, price: number) => ((tokens ?? 0) * price) / 1_000_000;
  return per(usage.input_tokens, p.inputPerMTok) + per(usage.output_tokens, p.outputPerMTok) + per(usage.cache_creation_input_tokens, p.cacheWritePerMTok ?? p.inputPerMTok) + per(usage.cache_read_input_tokens, p.cacheReadPerMTok ?? p.inputPerMTok);
}

export class BudgetExceededError extends Error {
  constructor(public readonly key: string, public readonly spent: number, public readonly limit: number) {
    super(`LLM budget exceeded for "${key}": ${spent.toFixed(4)} / ${limit}`);
    this.name = 'BudgetExceededError';
  }
}

/** キー(ユーザー/テナント/機能)ごとの累計費用を管理する。assertWithin を呼び出し前に、record を呼び出し後に使う。 */
export class CostTracker {
  private spent = new Map<string, number>();
  private tokens = new Map<string, number>();
  constructor(private readonly pricing: Pricing, private readonly limits: { perKey?: number; total?: number } = {}) {}

  assertWithin(key: string): void {
    const s = this.spent.get(key) ?? 0;
    if (this.limits.perKey !== undefined && s >= this.limits.perKey) throw new BudgetExceededError(key, s, this.limits.perKey);
    if (this.limits.total !== undefined && this.total >= this.limits.total) throw new BudgetExceededError('(total)', this.total, this.limits.total);
  }
  record(key: string, usage: Usage): number {
    const cost = computeCost(usage, this.pricing);
    this.spent.set(key, (this.spent.get(key) ?? 0) + cost);
    this.tokens.set(key, (this.tokens.get(key) ?? 0) + usage.input_tokens + usage.output_tokens);
    return cost;
  }
  get total(): number {
    let t = 0;
    for (const v of this.spent.values()) t += v;
    return t;
  }
  report(): { key: string; cost: number; tokens: number }[] {
    return [...this.spent].map(([key, cost]) => ({ key, cost, tokens: this.tokens.get(key) ?? 0 })).sort((a, b) => b.cost - a.cost);
  }
}
