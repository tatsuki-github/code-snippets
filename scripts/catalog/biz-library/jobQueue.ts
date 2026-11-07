/** インメモリのジョブキュー: 同時実行数の制限・指数バックオフ付き再試行・遅延実行・安全な停止（drain）。再起動で消えるため、重要なジョブは DB/外部キューを使う。 */
export type JobOptions = { retries?: number; baseDelayMs?: number; maxDelayMs?: number; delayMs?: number };
type Job<T> = { run: () => Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void; attempt: number; o: Required<Omit<JobOptions, 'delayMs'>> };

export class JobQueue {
  private queue: Job<unknown>[] = [];
  private running = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private idleWaiters: (() => void)[] = [];
  private closed = false;

  constructor(private readonly concurrency = 4, private readonly defaults: JobOptions = {}) {
    if (!Number.isInteger(concurrency) || concurrency < 1) throw new RangeError('concurrency must be >= 1');
  }

  /** ジョブを登録し、最終結果（成功値 or 再試行を使い切った最後のエラー）を返す Promise を返す。 */
  add<T>(run: () => Promise<T>, options: JobOptions = {}): Promise<T> {
    if (this.closed) return Promise.reject(new Error('queue is closed'));
    const o = { retries: 3, baseDelayMs: 200, maxDelayMs: 10_000, ...this.defaults, ...options };
    return new Promise<T>((resolve, reject) => {
      const job: Job<T> = { run, resolve, reject, attempt: 0, o };
      if (options.delayMs && options.delayMs > 0) this.later(() => this.enqueue(job as Job<unknown>), options.delayMs);
      else this.enqueue(job as Job<unknown>);
    });
  }

  private later(fn: () => void, ms: number) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
      this.notifyIdle();
    }, ms);
    this.timers.add(t);
  }
  private enqueue(job: Job<unknown>) {
    this.queue.push(job);
    this.pump();
  }
  private pump() {
    while (this.running < this.concurrency && this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.running++;
      let started: Promise<unknown>;
      try {
        started = Promise.resolve(job.run());
      } catch (e) {
        started = Promise.reject(e); // run が同期的に例外を投げても running を戻し、再試行・reject に流す
      }
      started.then(
        (v) => {
          this.running--;
          job.resolve(v);
          this.after();
        },
        (e) => {
          this.running--;
          if (job.attempt < job.o.retries) {
            const delay = Math.min(job.o.maxDelayMs, job.o.baseDelayMs * 2 ** job.attempt) * (0.5 + Math.random() / 2);
            job.attempt++;
            this.later(() => this.enqueue(job), delay);
          } else job.reject(e);
          this.after();
        },
      );
    }
  }
  private after() {
    this.pump();
    this.notifyIdle();
  }
  private notifyIdle() {
    if (this.running === 0 && this.queue.length === 0 && this.timers.size === 0) for (const w of this.idleWaiters.splice(0)) w();
  }

  get pending() {
    return this.queue.length + this.running + this.timers.size;
  }
  /** 実行中・待機中・再試行待ち・遅延中のジョブがすべて終わるまで待つ。 */
  onIdle(): Promise<void> {
    return this.pending === 0 ? Promise.resolve() : new Promise((r) => this.idleWaiters.push(r));
  }
  /** 新規受付を止め、既存ジョブの完了を待つ（SIGTERM のグレースフルシャットダウン用）。 */
  async close(): Promise<void> {
    this.closed = true;
    await this.onIdle();
  }
}
