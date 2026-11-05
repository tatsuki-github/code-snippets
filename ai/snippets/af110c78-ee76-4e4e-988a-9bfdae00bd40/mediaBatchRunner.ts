export interface MediaBatchItem {
  index: number;
  filename: string;
  mimeType?: string;
  data: string;
}

export interface MediaBatchSlot {
  index: number;
  filename: string;
  status: 'pending' | 'completed' | 'failed';
  text?: string;
  error?: string;
  cost?: number;
}

export interface MediaBatchProgress {
  completed: number;
  failed: number;
  total: number;
}

export const MEDIA_BATCH_WALL_MS = 10 * 60 * 1000;

export interface MediaBatchRunnerOptions {
  items: MediaBatchItem[];
  concurrency: number;
  processOne: (item: MediaBatchItem) => Promise<{ text: string; cost?: number }>;
  onItemComplete: (slots: MediaBatchSlot[], progress: MediaBatchProgress) => void;
  shouldAbort?: () => boolean;
  batchWallMs?: number;
}

function progressOf(slots: MediaBatchSlot[]): MediaBatchProgress {
  return {
    completed: slots.filter((slot) => slot.status === 'completed').length,
    failed: slots.filter((slot) => slot.status === 'failed').length,
    total: slots.length,
  };
}

function replaceSlot(slots: MediaBatchSlot[], next: MediaBatchSlot): void {
  const index = slots.findIndex((slot) => slot.index === next.index);
  if (index >= 0) slots[index] = next;
}

function failUntouched(slots: MediaBatchSlot[], error: string): void {
  for (const slot of slots) {
    if (slot.status === 'pending') {
      replaceSlot(slots, { ...slot, status: 'failed', error });
    }
  }
}

export async function runMediaBatch(
  options: MediaBatchRunnerOptions,
): Promise<{ slots: MediaBatchSlot[]; totalCost: number; progress: MediaBatchProgress }> {
  const concurrency = Math.max(1, options.concurrency);
  const wallMs = options.batchWallMs ?? MEDIA_BATCH_WALL_MS;
  const startedAt = Date.now();
  const slots: MediaBatchSlot[] = options.items.map((item) => ({
    index: item.index,
    filename: item.filename,
    status: 'pending',
  }));
  let totalCost = 0;
  let nextIndex = 0;

  const emit = () => {
    const sorted = [...slots].sort((a, b) => a.index - b.index);
    options.onItemComplete(sorted, progressOf(sorted));
  };

  emit();

  const timedOut = () => Date.now() - startedAt >= wallMs;
  const stopStarting = () => options.shouldAbort?.() === true || timedOut();

  const runOne = async (item: MediaBatchItem) => {
    try {
      const result = await options.processOne(item);
      const cost = result.cost ?? 0;
      totalCost += cost;
      replaceSlot(slots, {
        index: item.index,
        filename: item.filename,
        status: 'completed',
        text: result.text,
        ...(cost ? { cost } : {}),
      });
    } catch (error) {
      replaceSlot(slots, {
        index: item.index,
        filename: item.filename,
        status: 'failed',
        error: error instanceof Error ? error.message : String(error),
      });
    }
    emit();
  };

  const workerCount = Math.min(concurrency, options.items.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (nextIndex < options.items.length) {
      if (stopStarting()) return;
      const current = options.items[nextIndex];
      nextIndex += 1;
      await runOne(current);
    }
  });

  await Promise.all(workers);

  const hadPending = slots.some((slot) => slot.status === 'pending');
  if (options.shouldAbort?.()) {
    failUntouched(slots, '中止されました');
  } else if (timedOut()) {
    failUntouched(slots, 'バッチの制限時間を超えました');
  }
  if (hadPending) emit();

  const sorted = [...slots].sort((a, b) => a.index - b.index);
  return { slots: sorted, totalCost, progress: progressOf(sorted) };
}
