/**
 * 途中から再開できるバッチ処理。大量の項目を並列数を制限して処理し、終わった項目を記録（チェックポイント）する。
 * 落ちても、もう一度同じ入力で実行すれば、終わっていない項目だけを処理する。失敗は集めて返し、他の項目は止めない。外部ライブラリ不要。
 */
export interface CheckpointStore {
  has(id: string): boolean | Promise<boolean>;
  add(id: string): void | Promise<void>;
}
export class MemoryCheckpointStore implements CheckpointStore {
  readonly done = new Set<string>();
  has(id: string) { return this.done.has(id); }
  add(id: string) { this.done.add(id); }
}
export type RunReport<T> = { total: number; skipped: number; succeeded: number; failed: { item: T; error: unknown }[]; aborted: boolean };

export async function runWithCheckpoint<T>(
  items: T[],
  o: {
    id: (item: T) => string;
    process: (item: T) => Promise<void>;
    store: CheckpointStore;
    concurrency?: number;
    signal?: AbortSignal;
    onProgress?: (p: { done: number; total: number }) => void;
    /** 失敗が連続でこの回数に達したら中断（外部の障害で全件失敗するのを避ける）。既定は無効 */
    stopAfterConsecutiveFailures?: number;
  },
): Promise<RunReport<T>> {
  const seen = new Set<string>();
  for (const it of items) {
    const id = o.id(it);
    if (seen.has(id)) throw new Error(`id が重複しています: ${id}`);
    seen.add(id);
  }
  const report: RunReport<T> = { total: items.length, skipped: 0, succeeded: 0, failed: [], aborted: false };
  const limit = Math.max(1, Math.floor(o.concurrency ?? 4));
  let next = 0, finished = 0, streak = 0, stop = false;
  const worker = async () => {
    while (!stop) {
      if (o.signal?.aborted) { report.aborted = true; return; }
      const idx = next++;
      if (idx >= items.length) return;
      const item = items[idx]!;
      const id = o.id(item);
      if (await o.store.has(id)) report.skipped++;
      else {
        try {
          await o.process(item);
          await o.store.add(id); // 成功してから記録（記録前に落ちたら次回やり直し = 処理は冪等にする）
          report.succeeded++;
          streak = 0;
        } catch (error) {
          report.failed.push({ item, error });
          if (o.stopAfterConsecutiveFailures && ++streak >= o.stopAfterConsecutiveFailures) { stop = true; report.aborted = true; }
        }
      }
      o.onProgress?.({ done: ++finished, total: items.length });
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) || 1 }, worker));
  return report;
}
