/**
 * 定期実行ジョブのスケジューラ（cron 式・一定間隔）。常駐プロセスや小さなサーバーで、バックアップ・集計・同期・通知を決まった時刻に動かす。
 * - 重複実行の防止: 前の実行が終わっていなければ飛ばす（skip）か、順番待ちにする（queue）。lockDir を渡すと、複数のプロセス・複数の台数からでも同じジョブは 1 つしか動かない（ロックファイル。落ちたプロセスのロックは自動で引き継ぐ）。
 * - 再試行（回数・待ち時間）、タイムアウト（AbortSignal でジョブへ伝える）、履歴（JSON Lines）、止まっていた間の取りこぼしを 1 回だけ実行（catchUp）。
 * - 停止は猶予つき（実行中のジョブに中断を伝え、終わるのを待つ）。時計とタイマーは差し替えられる（テスト用）。
 * 時刻は tzOffsetMinutes（日本は 540）の時刻で cron を解釈する（サーバーのタイムゾーンに依存しない）。
 * 1 台・1 プロセスで動く前提のスケジューラで、分散ジョブキューではない。ジョブは「同じ入力で 2 回動いても壊れない」ように作る（取りこぼしの再実行・再試行・ロックの引き継ぎで、まれに重複して動きうる）。
 */
import { appendFile, mkdir, open, readFile, rm } from 'node:fs/promises';
import { hostname } from 'node:os';
import { dirname, join } from 'node:path';
import { nextRun, parseCron } from './cron';

export type JobContext = {
  name: string;
  /** 何回目の試行か（1 から）。 */
  attempt: number;
  /** この実行がもともと予定されていた時刻。 */
  scheduledFor: Date;
  /** タイムアウト・停止で中断されたら発火する。長い処理はこれを見て途中でやめる。 */
  signal: AbortSignal;
  log: (message: string) => void;
};
export type JobDef = {
  /** 英数字・. _ - の 64 文字まで。 */
  name: string;
  schedule: { cron: string } | { everyMs: number };
  run: (ctx: JobContext) => unknown | Promise<unknown>;
  /** 既定 5 分。 */
  timeoutMs?: number;
  /** 失敗したときの再試行。max は再試行の回数（最初の 1 回は含まない）。backoffMs は待ち時間（配列なら試行ごと）。 */
  retries?: { max: number; backoffMs: number | readonly number[] };
  /** 前の実行が終わっていないとき。既定 skip。 */
  overlap?: 'skip' | 'queue';
  /** 'run-once': 止まっていた間に予定があった場合、起動時に 1 回だけ実行する（履歴が必要）。既定 none。 */
  catchUp?: 'none' | 'run-once';
};
export type JobStatus = 'ok' | 'failed' | 'timeout' | 'aborted' | 'skipped-overlap' | 'skipped-locked';
export type JobRecord = { job: string; status: JobStatus; scheduledFor: string; startedAt: string; endedAt: string; durationMs: number; attempts: number; error?: string };
export type Clock = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};
export type SchedulerOptions = {
  tzOffsetMinutes?: number;
  /** 履歴の JSON Lines ファイル。 */
  historyPath?: string;
  /** 複数のプロセスで同じジョブを同時に動かさないためのロックファイルの置き場所。 */
  lockDir?: string;
  onEvent?: (record: JobRecord) => void;
  clock?: Clock;
};
export class SchedulerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchedulerError';
  }
}
const realClock: Clock = { now: () => Date.now(), setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout) };
const MAX_DELAY = 2 ** 31 - 1;
const MAX_WAKE = 3_600_000; // 長い待ちでも 1 時間ごとに起きて、ずれを直す

export function createScheduler(jobs: readonly JobDef[], options: SchedulerOptions = {}) {
  const clock = options.clock ?? realClock;
  const tz = options.tzOffsetMinutes ?? 0;
  const byName = new Map<string, JobDef>();
  for (const j of jobs) {
    if (!/^[A-Za-z0-9._-]{1,64}$/.test(j.name)) throw new SchedulerError(`ジョブ名が不正です: ${j.name}`);
    if (byName.has(j.name)) throw new SchedulerError(`ジョブ名が重複しています: ${j.name}`);
    if ('cron' in j.schedule) {
      try {
        parseCron(j.schedule.cron);
      } catch (e) {
        throw new SchedulerError(`cron 式が不正です（${j.name}）: ${(e as Error).message}`);
      }
    } else if (!(Number.isFinite(j.schedule.everyMs) && j.schedule.everyMs >= 10)) throw new SchedulerError(`everyMs は 10 以上にしてください（${j.name}）`);
    if (j.retries && (!Number.isInteger(j.retries.max) || j.retries.max < 0 || j.retries.max > 20)) throw new SchedulerError(`retries.max は 0〜20 の整数にしてください（${j.name}）`);
    byName.set(j.name, j);
  }

  /** after より後の次の予定時刻（ミリ秒）。 */
  const next = (job: JobDef, after: number): number | null => {
    if ('everyMs' in job.schedule) return after + job.schedule.everyMs;
    const local = nextRun(job.schedule.cron, new Date(after + tz * 60_000), { utc: true }); // tz ぶんずらした時刻を UTC として解釈する
    return local ? local.getTime() - tz * 60_000 : null;
  };

  type State = { timer?: unknown; running: boolean; abort?: AbortController; queued: number[]; nextAt?: number; last?: JobRecord; releaseTimer?: unknown };
  const state = new Map<string, State>([...byName.keys()].map((n) => [n, { running: false, queued: [] }]));
  let started = false;
  const inflight = new Set<Promise<unknown>>();
  const stamp = (ms: number) => new Date(ms).toISOString();

  const record = async (r: JobRecord) => {
    state.get(r.job)!.last = r;
    if (options.historyPath) {
      await mkdir(dirname(options.historyPath), { recursive: true });
      await appendFile(options.historyPath, `${JSON.stringify(r)}\n`);
    }
    try {
      options.onEvent?.(r);
    } catch {
      /* 通知の失敗でスケジューラを止めない */
    }
  };

  // ---- 複数プロセスの排他（ロックファイル）
  const lockPath = (name: string) => join(options.lockDir!, `${name}.lock`);
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch (e) {
      return (e as NodeJS.ErrnoException).code === 'EPERM';
    }
  };
  async function acquire(job: JobDef): Promise<boolean> {
    if (!options.lockDir) return true;
    await mkdir(options.lockDir, { recursive: true });
    const staleMs = (job.timeoutMs ?? 300_000) * 2 + 60_000;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const fh = await open(lockPath(job.name), 'wx');
        await fh.writeFile(JSON.stringify({ pid: process.pid, host: hostname(), at: clock.now() }));
        await fh.close();
        return true;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        const held = await readFile(lockPath(job.name), 'utf8').then((t) => {
          try {
            const v = JSON.parse(t) as { pid: number; host: string; at: number };
            return typeof v?.pid === 'number' && typeof v.at === 'number' ? v : null; // 壊れたロックファイルは、持ち主不明として引き継ぐ
          } catch {
            return null;
          }
        }, () => null);
        // 持ち主が落ちている（同じ台のプロセスがいない）か、長く居座っている（ハング）ロックは引き継ぐ
        const stale = !held || (held.host === hostname() && !alive(held.pid)) || clock.now() - held.at > staleMs;
        if (!stale) return false;
        await rm(lockPath(job.name), { force: true });
      }
    }
    return false;
  }
  const release = (job: JobDef) => (options.lockDir ? rm(lockPath(job.name), { force: true }) : Promise.resolve());

  // ---- 1 回の実行（再試行・タイムアウトを含む）
  async function execute(job: JobDef, scheduledFor: number): Promise<JobRecord> {
    const st = state.get(job.name)!;
    const startedAt = clock.now();
    const base = { job: job.name, scheduledFor: stamp(scheduledFor), startedAt: stamp(startedAt) };
    const finish = (status: JobStatus, attempts: number, error?: string): JobRecord => ({ ...base, status, endedAt: stamp(clock.now()), durationMs: clock.now() - startedAt, attempts, ...(error ? { error } : {}) });
    if (st.running) {
      if (job.overlap === 'queue') {
        st.queued.push(scheduledFor);
        return finish('skipped-overlap', 0, '前の実行が終わるのを待ちます');
      }
      const r = finish('skipped-overlap', 0, '前の実行がまだ終わっていません');
      await record(r);
      return r;
    }
    st.running = true;
    let locked = false;
    try {
      locked = await acquire(job);
      if (!locked) {
        const r = finish('skipped-locked', 0, '別のプロセスが実行中です');
        await record(r);
        return r;
      }
      const maxAttempts = 1 + (job.retries?.max ?? 0);
      let lastError = '';
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const abort = new AbortController();
        st.abort = abort;
        let timer: unknown;
        const timedOut = new Promise<'timeout'>((resolve) => {
          timer = clock.setTimeout(() => {
            abort.abort();
            resolve('timeout');
          }, Math.min(job.timeoutMs ?? 300_000, MAX_DELAY));
        });
        const work = (async () => job.run({ name: job.name, attempt, scheduledFor: new Date(scheduledFor), signal: abort.signal, log: (m) => options.onEvent?.({ ...base, status: 'ok', endedAt: stamp(clock.now()), durationMs: 0, attempts: attempt, error: `log: ${m}` }) }))();
        const outcome = await Promise.race([work.then(() => 'ok' as const, (e: unknown) => ({ error: e })), timedOut]);
        clock.clearTimeout(timer);
        if (outcome === 'ok') {
          const r = finish('ok', attempt);
          await record(r);
          return r;
        }
        if (outcome === 'timeout') {
          // ジョブが終わらなくても、次の実行のために待ち続けはしない（ただし本当に終わるまでは「実行中」として扱う）
          inflight.add(work.catch(() => {}));
          lastError = `${job.timeoutMs ?? 300_000} ms でタイムアウトしました`;
          if (attempt === maxAttempts || stopping) {
            const r = finish(stopping ? 'aborted' : 'timeout', attempt, lastError);
            await record(r);
            return r;
          }
        } else {
          lastError = (outcome.error as Error)?.message ?? String(outcome.error);
          if (stopping) {
            const r = finish('aborted', attempt, lastError);
            await record(r);
            return r;
          }
        }
        if (attempt < maxAttempts) {
          const b = job.retries!.backoffMs;
          const wait = typeof b === 'number' ? b : (b[attempt - 1] ?? b[b.length - 1] ?? 0);
          await new Promise<void>((resolve) => clock.setTimeout(resolve, Math.min(wait, MAX_DELAY)));
        }
      }
      const r = finish('failed', maxAttempts, lastError);
      await record(r);
      return r;
    } finally {
      st.running = false;
      st.abort = undefined;
      if (locked) await release(job);
      const queued = st.queued.shift();
      if (queued !== undefined && !stopping) {
        const p = execute(job, queued).catch(() => {});
        inflight.add(p);
        void p.finally(() => inflight.delete(p));
      }
    }
  }

  // ---- 予定の管理
  let stopping = false;
  function arm(job: JobDef, after: number) {
    const st = state.get(job.name)!;
    const at = next(job, after);
    st.nextAt = at ?? undefined;
    if (at === null) return;
    const wake = () => {
      if (!started || stopping) return;
      const left = at - clock.now();
      if (left > 0) {
        st.timer = clock.setTimeout(wake, Math.min(left, MAX_WAKE, MAX_DELAY)); // 長い待ちは区切って、時計のずれを直す
        return;
      }
      const p = execute(job, at).catch(() => {});
      inflight.add(p);
      void p.finally(() => inflight.delete(p));
      arm(job, Math.max(at, clock.now())); // 実行の終わりを待たずに、次の予定を決める（待ち時間が実行時間でずれない）
    };
    const left = at - clock.now();
    st.timer = clock.setTimeout(wake, Math.max(0, Math.min(left, MAX_WAKE, MAX_DELAY)));
  }
  const readHistory = async (limit = 100): Promise<JobRecord[]> => {
    if (!options.historyPath) return [];
    const text = await readFile(options.historyPath, 'utf8').catch(() => '');
    return text.split('\n').filter(Boolean).flatMap((l) => {
      try {
        return [JSON.parse(l) as JobRecord];
      } catch {
        return []; // 壊れた行（書き込み中の電源断など）は無視
      }
    }).slice(-limit);
  };

  return {
    /** 予定を開始する。catchUp: 'run-once' のジョブは、止まっていた間の予定があれば先に 1 回実行する。 */
    async start(): Promise<void> {
      if (started) throw new SchedulerError('すでに開始しています');
      started = true;
      stopping = false;
      const now = clock.now();
      const history = options.historyPath ? await readHistory(10_000) : [];
      for (const job of byName.values()) {
        if (job.catchUp === 'run-once' && options.historyPath) {
          const ran = history.filter((r) => r.job === job.name && (r.status === 'ok' || r.status === 'failed' || r.status === 'timeout')).at(-1);
          if (ran) {
            const missed = next(job, Date.parse(ran.scheduledFor));
            if (missed !== null && missed <= now) {
              const p = execute(job, missed).catch(() => {});
              inflight.add(p);
              void p.finally(() => inflight.delete(p));
            }
          }
        }
        arm(job, now);
      }
    },
    /** 止める。実行中のジョブには中断を伝え、graceMs（既定 10 秒）まで終わるのを待つ。まだ動いているジョブ名を返す。 */
    async stop(graceMs = 10_000): Promise<string[]> {
      stopping = true;
      started = false;
      for (const st of state.values()) {
        clock.clearTimeout(st.timer);
        st.queued = [];
        st.abort?.abort();
      }
      // 猶予は実際の経過時間で数える（差し替えた時計が止まっていても、停止は終わる）
      let graceTimer: NodeJS.Timeout | undefined;
      const deadline = new Promise<'late'>((resolve) => (graceTimer = setTimeout(() => resolve('late'), graceMs)));
      await Promise.race([Promise.allSettled([...inflight]), deadline]);
      clearTimeout(graceTimer);
      return [...state].filter(([, s]) => s.running).map(([n]) => n);
    },
    /** 予定とは別に、いますぐ実行する（重複実行の防止・ロックは同じように効く）。 */
    async runNow(name: string): Promise<JobRecord> {
      const job = byName.get(name);
      if (!job) throw new SchedulerError(`ジョブがありません: ${name}`);
      return execute(job, clock.now());
    },
    status: () => [...byName.values()].map((j) => ({ name: j.name, running: state.get(j.name)!.running, nextRunAt: state.get(j.name)!.nextAt === undefined ? null : stamp(state.get(j.name)!.nextAt!), last: state.get(j.name)!.last ?? null })),
    /** 履歴（新しい順）。 */
    async history(name?: string, limit = 50): Promise<JobRecord[]> {
      return (await readHistory(100_000)).filter((r) => !name || r.job === name).reverse().slice(0, limit);
    },
  };
}
