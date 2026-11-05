/** プロンプトやモデルを変えたときの品質退行を検知する簡易評価ハーネス: テストケース × チェック関数を並列実行し、合否と集計を返す。CI で閾値を下回ったら失敗させる用途。 */
export type EvalCase<I = string> = { name: string; input: I; checks: Check[] };
export type Check = (output: string) => string | null; // 失敗理由 or null
export type CaseResult = { name: string; passed: boolean; failures: string[]; output: string; error?: string; ms: number };
export type EvalSummary = { results: CaseResult[]; passed: number; total: number; passRate: number };

export const contains = (s: string, ignoreCase = true): Check => (o) => ((ignoreCase ? o.toLowerCase().includes(s.toLowerCase()) : o.includes(s)) ? null : `「${s}」を含む必要があります`);
export const notContains = (s: string): Check => (o) => (o.includes(s) ? `「${s}」を含んではいけません` : null);
export const matches = (re: RegExp): Check => (o) => (new RegExp(re.source, re.flags.replace('g', '')).test(o) ? null : `${re} に一致する必要があります`);
export const maxLength = (n: number): Check => (o) => ([...o].length <= n ? null : `${n} 文字以内である必要があります（${[...o].length}）`);
export const isJson = (validate?: (v: unknown) => string | null): Check => (o) => {
  try {
    const value: unknown = JSON.parse(o);
    return validate ? validate(value) : null;
  } catch {
    return 'JSON として解析できません';
  }
};

/** 並列数を制限して配列を処理する（順序は保持）。 */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be >= 1');
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!, i);
    }
  }));
  return out;
}

export async function runEval<I = string>(cases: readonly EvalCase<I>[], run: (input: I) => Promise<string>, o: { concurrency?: number } = {}): Promise<EvalSummary> {
  const results = await mapLimit(cases, o.concurrency ?? 3, async (c): Promise<CaseResult> => {
    const t0 = Date.now();
    try {
      const output = await run(c.input);
      const failures = c.checks.map((k) => k(output)).filter((x): x is string => x !== null);
      return { name: c.name, passed: failures.length === 0, failures, output, ms: Date.now() - t0 };
    } catch (e) {
      return { name: c.name, passed: false, failures: ['実行エラー'], output: '', error: (e as Error).message, ms: Date.now() - t0 };
    }
  });
  const passed = results.filter((r) => r.passed).length;
  return { results, passed, total: results.length, passRate: results.length ? passed / results.length : 1 };
}
