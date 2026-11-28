/**
 * サガ（補償つきの複数ステップ処理）。「在庫を押さえる → 決済する → 配送を手配する」のように、
 * 複数のサービスにまたがる処理が途中で失敗したら、完了済みのステップを逆順に取り消す（補償）。外部ライブラリ不要。
 * 補償は冪等に書くこと（再実行されうる）。実行の状態を保存して再開する仕組みは含まない（利用先で永続化する）。
 */
export type SagaStep<C> = {
  name: string;
  run: (ctx: C) => Promise<Partial<C> | void>;
  /** 取り消し。run が完了したステップだけが対象。省略すると取り消し不要 */
  compensate?: (ctx: C) => Promise<void>;
  /** この回数まで run を再試行する（既定 1 = 再試行なし）。一時的な障害向け */
  attempts?: number;
};
export type SagaResult<C> =
  | { ok: true; ctx: C; completed: string[] }
  | { ok: false; failedStep: string; error: unknown; ctx: C; completed: string[]; compensated: string[]; compensationErrors: { step: string; error: unknown }[] };

export async function runSaga<C extends object>(steps: SagaStep<C>[], initial: C, o: { signal?: AbortSignal } = {}): Promise<SagaResult<C>> {
  let ctx = { ...initial };
  const completed: SagaStep<C>[] = [];
  for (const step of steps) {
    try {
      if (o.signal?.aborted) throw new Error('中断されました');
      let lastError: unknown;
      let out: Partial<C> | void = undefined;
      let ok = false;
      for (let i = 0; i < (step.attempts ?? 1); i++) {
        try { out = await step.run(ctx); ok = true; break; } catch (e) { lastError = e; }
      }
      if (!ok) throw lastError;
      if (out) ctx = { ...ctx, ...out }; // 次のステップへ受け渡す値（決済 ID など）
      completed.push(step);
    } catch (error) {
      const compensated: string[] = [];
      const compensationErrors: { step: string; error: unknown }[] = [];
      for (const done of [...completed].reverse()) {
        if (!done.compensate) continue;
        try { await done.compensate(ctx); compensated.push(done.name); } catch (e) { compensationErrors.push({ step: done.name, error: e }); } // 1 つ失敗しても残りは続ける
      }
      return { ok: false, failedStep: step.name, error, ctx, completed: completed.map((s) => s.name), compensated, compensationErrors };
    }
  }
  return { ok: true, ctx, completed: completed.map((s) => s.name) };
}
