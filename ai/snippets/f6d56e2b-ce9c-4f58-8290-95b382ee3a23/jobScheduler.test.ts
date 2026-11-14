import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createScheduler, SchedulerError, type Clock, type JobDef } from './jobScheduler';

/** 手動で進める時計。タイマーは時刻の順に発火し、そのつど非同期の処理が落ち着くまで待つ。 */
function fakeClock(start: number) {
  let now = start;
  let seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const delays: number[] = [];
  const settle = async () => {
    for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
  };
  const clock: Clock = {
    now: () => now,
    setTimeout: (fn, ms) => {
      delays.push(ms);
      const id = ++seq;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout: (h) => void timers.delete(h as number),
  };
  const advance = async (ms: number) => {
    await settle(); // 実行中の処理がタイマーを登録し終えてから進める
    const target = now + ms;
    for (;;) {
      const due = [...timers].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!due) break;
      timers.delete(due[0]);
      now = Math.max(now, due[1].at);
      due[1].fn();
      await settle();
    }
    now = target;
    await settle();
  };
  return { clock, advance, settle, delays, get now() { return now; } };
}
const T0 = Date.parse('2026-03-01T00:00:00Z');
let dir = '';
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'jobsched-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));
const iso = (ms: number) => new Date(ms).toISOString();

describe('予定どおりに動く', () => {
  it('cron: 日本時間（+540 分）の 3:00 に動き、同じ日に 2 回は動かない', async () => {
    const f = fakeClock(T0); // 2026-03-01 09:00 JST
    const ran: string[] = [];
    const s = createScheduler([{ name: 'nightly', schedule: { cron: '0 3 * * *' }, run: ({ scheduledFor }) => void ran.push(iso(scheduledFor.getTime())) }], { clock: f.clock, tzOffsetMinutes: 540 });
    await s.start();
    expect(s.status()[0]!.nextRunAt).toBe('2026-03-01T18:00:00.000Z'); // 3/2 3:00 JST
    await f.advance(18 * 3600_000 - 1); // 9:00 JST から、次の 3:00 JST まで 18 時間
    expect(ran).toEqual([]);
    await f.advance(2);
    expect(ran).toEqual(['2026-03-01T18:00:00.000Z']);
    await f.advance(23 * 3600_000);
    expect(ran).toHaveLength(1);
    await f.advance(2 * 3600_000);
    expect(ran).toEqual(['2026-03-01T18:00:00.000Z', '2026-03-02T18:00:00.000Z']);
    await s.stop(0);
  });
  it('一定間隔（everyMs）。実行に時間がかかっても、予定の間隔はずれない', async () => {
    const f = fakeClock(T0);
    const starts: number[] = [];
    const s = createScheduler([{ name: 'tick', schedule: { everyMs: 1000 }, overlap: 'queue', run: async () => { starts.push(f.now); await new Promise((r) => f.clock.setTimeout(() => r(null), 300)); } }], { clock: f.clock });
    await s.start();
    await f.advance(3500);
    expect(starts.map((x) => x - T0)).toEqual([1000, 2000, 3000]);
    await s.stop(0);
  });
  it('長い待ち（来年の cron）でも、タイマーは 1 時間以内に区切られ、32 ビットを超えない', async () => {
    const f = fakeClock(T0);
    const s = createScheduler([{ name: 'yearly', schedule: { cron: '0 0 1 1 *' }, run: () => {} }], { clock: f.clock });
    await s.start();
    expect(Math.max(...f.delays)).toBeLessThanOrEqual(3_600_000);
    await f.advance(3 * 86_400_000);
    expect(Math.max(...f.delays)).toBeLessThanOrEqual(3_600_000);
    await s.stop(0);
  });
  it('実際の時計でも動く（短い間隔）', async () => {
    let n = 0;
    const s = createScheduler([{ name: 'real', schedule: { everyMs: 30 }, run: () => void n++ }]);
    await s.start();
    await new Promise((r) => setTimeout(r, 300));
    expect(await s.stop(1000)).toEqual([]);
    const after = n;
    expect(after).toBeGreaterThanOrEqual(3);
    await new Promise((r) => setTimeout(r, 120));
    expect(n).toBe(after); // 止めたあとは動かない
  });
});

describe('重複実行の防止・再試行・タイムアウト', () => {
  it('overlap: skip（既定）: 前の実行が終わっていなければ飛ばし、履歴に残す', async () => {
    const f = fakeClock(T0);
    let release!: () => void;
    let runs = 0;
    const events: string[] = [];
    const s = createScheduler([{ name: 'slow', schedule: { everyMs: 100 }, timeoutMs: 100_000, run: () => { runs++; return new Promise<void>((r) => (release = r)); } }], { clock: f.clock, onEvent: (r) => events.push(r.status) });
    await s.start();
    await f.advance(350);
    expect(runs).toBe(1);
    expect(events.filter((e) => e === 'skipped-overlap')).toHaveLength(2);
    expect(s.status()[0]!.running).toBe(true);
    release();
    await f.settle();
    expect(s.status()[0]!.running).toBe(false);
    await s.stop(0);
  });
  it('overlap: queue: 終わったあとに順番に実行する（同時には動かない）', async () => {
    const f = fakeClock(T0);
    let concurrent = 0;
    let maxConcurrent = 0;
    let runs = 0;
    const s = createScheduler([{ name: 'q', schedule: { everyMs: 100 }, overlap: 'queue', run: async () => { runs++; concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); await new Promise((r) => f.clock.setTimeout(() => r(null), 250)); concurrent--; } }], { clock: f.clock });
    await s.start();
    await f.advance(1000);
    expect(maxConcurrent).toBe(1);
    expect(runs).toBeGreaterThanOrEqual(3);
    await s.stop(0);
  });
  it('再試行: 失敗したら待ち時間（配列なら試行ごと）をおいて再試行し、成功したら止まる。試行回数が引数に渡る', async () => {
    const f = fakeClock(T0);
    const attempts: number[] = [];
    const times: number[] = [];
    const s = createScheduler([{ name: 'flaky', schedule: { everyMs: 1_000_000 }, retries: { max: 3, backoffMs: [1000, 5000] }, run: ({ attempt }) => { attempts.push(attempt); times.push(f.now - T0); if (attempt < 3) throw new Error(`fail ${attempt}`); } }], { clock: f.clock });
    await s.start();
    const p = s.runNow('flaky');
    await f.advance(1000);
    await f.advance(5000);
    const r = await p;
    expect(attempts).toEqual([1, 2, 3]);
    expect(times).toEqual([0, 1000, 6000]);
    expect(r).toMatchObject({ status: 'ok', attempts: 3 });
    await s.stop(0);
  });
  it('再試行をしても失敗したら failed（最後のエラーを記録）。同期で投げても・文字列を投げても扱える', async () => {
    const f = fakeClock(T0);
    const s = createScheduler([{ name: 'bad', schedule: { everyMs: 1_000_000 }, retries: { max: 1, backoffMs: 10 }, run: () => { throw 'plain string'; } }, { name: 'bad2', schedule: { everyMs: 1_000_000 }, run: async () => { throw new Error('boom'); } }], { clock: f.clock });
    const p = s.runNow('bad');
    await f.advance(20);
    expect(await p).toMatchObject({ status: 'failed', attempts: 2, error: 'plain string' });
    expect(await s.runNow('bad2')).toMatchObject({ status: 'failed', attempts: 1, error: 'boom' });
  });
  it('タイムアウト: signal が中断され、記録は timeout。ジョブが終わらなくても、スケジューラは待ち続けない', async () => {
    const f = fakeClock(T0);
    let aborted = false;
    const s = createScheduler([{ name: 'hang', schedule: { everyMs: 1_000_000 }, timeoutMs: 500, run: ({ signal }) => { signal.addEventListener('abort', () => (aborted = true)); return new Promise(() => {}); } }], { clock: f.clock });
    const p = s.runNow('hang');
    await f.advance(500);
    expect(await p).toMatchObject({ status: 'timeout', error: expect.stringContaining('タイムアウト') });
    expect(aborted).toBe(true);
  });
  it('停止: 実行中のジョブに中断を伝え、猶予まで待つ。終わらないものは名前を返す', async () => {
    const f = fakeClock(T0);
    let sawAbort = false;
    const s = createScheduler([{ name: 'coop', schedule: { everyMs: 50 }, timeoutMs: 100_000, run: ({ signal }) => new Promise<void>((_, rej) => signal.addEventListener('abort', () => { sawAbort = true; rej(new Error('stopped')); })) }, { name: 'stubborn', schedule: { everyMs: 50 }, timeoutMs: 100_000, run: () => new Promise(() => {}) }], { clock: f.clock });
    await s.start();
    await f.advance(60);
    expect(await s.stop(50)).toEqual(['stubborn']); // 猶予（実際の 50 ミリ秒）まで待って、終わらないものの名前を返す
    expect(sawAbort).toBe(true);
  });
  it('入力の検査: 名前・重複・cron・間隔・再試行の回数', () => {
    const ok = (o: Partial<JobDef>): JobDef => ({ name: 'x', schedule: { everyMs: 1000 }, run: () => {}, ...o });
    expect(() => createScheduler([ok({ name: 'a b' })])).toThrow(SchedulerError);
    expect(() => createScheduler([ok({ name: '../x' })])).toThrow(/ジョブ名/);
    expect(() => createScheduler([ok({}), ok({})])).toThrow(/重複/);
    expect(() => createScheduler([ok({ schedule: { cron: 'nope' } })])).toThrow(/cron/);
    expect(() => createScheduler([ok({ schedule: { cron: '* * * *' } })])).toThrow(/cron/);
    expect(() => createScheduler([ok({ schedule: { everyMs: 1 } })])).toThrow(/everyMs/);
    expect(() => createScheduler([ok({ schedule: { everyMs: NaN } })])).toThrow(/everyMs/);
    expect(() => createScheduler([ok({ retries: { max: 99, backoffMs: 1 } })])).toThrow(/retries/);
    expect(() => createScheduler([ok({ retries: { max: -1, backoffMs: 1 } })])).toThrow(/retries/);
    expect(() => createScheduler([ok({})]).runNow('missing')).rejects.toThrow(/ジョブがありません/);
  });
  it('二重に start() しない。onEvent が例外を投げても、スケジューラは止まらない', async () => {
    const f = fakeClock(T0);
    let n = 0;
    const s = createScheduler([{ name: 'e', schedule: { everyMs: 100 }, run: () => void n++ }], { clock: f.clock, onEvent: () => { throw new Error('listener bug'); } });
    await s.start();
    await expect(s.start()).rejects.toThrow(/すでに/);
    await f.advance(350);
    expect(n).toBe(3);
    await s.stop(0);
  });
});

describe('履歴・取りこぼし・複数プロセスの排他', () => {
  it('履歴が JSON Lines で残り、新しい順に読める。壊れた行は無視する', async () => {
    const f = fakeClock(T0);
    const historyPath = join(dir, 'sub/h.jsonl');
    const s = createScheduler([{ name: 'h', schedule: { everyMs: 1_000_000 }, run: () => {} }, { name: 'g', schedule: { everyMs: 1_000_000 }, run: () => { throw new Error('x'); } }], { clock: f.clock, historyPath });
    await s.runNow('h');
    await s.runNow('g');
    await s.runNow('h');
    expect((await readFile(historyPath, 'utf8')).trim().split('\n')).toHaveLength(3);
    await writeFile(historyPath, `${await readFile(historyPath, 'utf8')}{broken line\n`);
    expect((await s.history()).map((r) => `${r.job}:${r.status}`)).toEqual(['h:ok', 'g:failed', 'h:ok']);
    expect((await s.history('g'))[0]!.error).toBe('x');
    expect(await s.history('h', 1)).toHaveLength(1);
  });
  it('catchUp: 止まっていた間の予定は、起動時に 1 回だけ実行する。なければ実行しない', async () => {
    const historyPath = join(dir, 'h.jsonl');
    await mkdir(dir, { recursive: true });
    const old = { job: 'daily', status: 'ok', scheduledFor: '2026-02-26T03:00:00.000Z', startedAt: '2026-02-26T03:00:00.000Z', endedAt: '2026-02-26T03:00:05.000Z', durationMs: 5000, attempts: 1 };
    await writeFile(historyPath, `${JSON.stringify(old)}\n`);
    const f = fakeClock(Date.parse('2026-03-01T12:00:00Z')); // 3 日分の予定を逃した
    const ran: string[] = [];
    const def = (catchUp: 'run-once' | 'none'): JobDef => ({ name: 'daily', schedule: { cron: '0 3 * * *' }, catchUp, run: ({ scheduledFor }) => void ran.push(iso(scheduledFor.getTime())) });
    const none = createScheduler([def('none')], { clock: f.clock, historyPath });
    await none.start();
    await f.settle();
    expect(ran).toEqual([]);
    await none.stop(0);
    const once = createScheduler([def('run-once')], { clock: f.clock, historyPath });
    await once.start();
    await f.settle();
    expect(ran).toEqual(['2026-02-27T03:00:00.000Z']); // 1 回だけ（3 回ではない）
    await once.stop(0);
    // 履歴が直近なら、取りこぼしはない
    const f2 = fakeClock(Date.parse('2026-02-26T12:00:00Z'));
    ran.length = 0;
    const fresh = createScheduler([def('run-once')], { clock: f2.clock, historyPath });
    await fresh.start();
    await f2.settle();
    expect(ran).toEqual([]);
    await fresh.stop(0);
  });
  it('lockDir: 同じジョブは複数のスケジューラ（プロセス）から同時に動かない。終わればロックは消える', async () => {
    const f = fakeClock(T0);
    const lockDir = join(dir, 'locks');
    const until = async (cond: () => boolean) => {
      for (let i = 0; i < 200 && !cond(); i++) await new Promise((r) => setTimeout(r, 10)); // 実ファイルの I/O を待つ
      expect(cond()).toBe(true);
    };
    let release!: () => void;
    let runs = 0;
    const def: JobDef = { name: 'shared', schedule: { everyMs: 1_000_000 }, run: () => { runs++; return new Promise<void>((r) => (release = r)); } };
    const a = createScheduler([def], { clock: f.clock, lockDir });
    const b = createScheduler([def], { clock: f.clock, lockDir });
    const first = a.runNow('shared');
    await until(() => runs === 1);
    expect(existsSync(join(lockDir, 'shared.lock'))).toBe(true);
    expect(await b.runNow('shared')).toMatchObject({ status: 'skipped-locked' });
    expect(runs).toBe(1);
    release();
    expect((await first).status).toBe('ok');
    expect(existsSync(join(lockDir, 'shared.lock'))).toBe(false);
    const again = b.runNow('shared');
    await until(() => runs === 2);
    release();
    expect((await again).status).toBe('ok');
  });
  it('落ちたプロセスのロック・長く居座るロックは引き継ぐ。別の台のロックは時間が経つまで引き継がない', async () => {
    const f = fakeClock(T0);
    const lockDir = join(dir, 'locks');
    await mkdir(lockDir, { recursive: true });
    const { hostname } = await import('node:os');
    const def: JobDef = { name: 'j', schedule: { everyMs: 1_000_000 }, timeoutMs: 1000, run: () => {} };
    const s = createScheduler([def], { clock: f.clock, lockDir });
    // 同じ台で、すでにいないプロセス
    await writeFile(join(lockDir, 'j.lock'), JSON.stringify({ pid: 2 ** 30, host: hostname(), at: T0 }));
    expect((await s.runNow('j')).status).toBe('ok');
    // 別の台のロック（新しい）は尊重する
    await writeFile(join(lockDir, 'j.lock'), JSON.stringify({ pid: 1, host: 'other-host', at: T0 }));
    expect((await s.runNow('j')).status).toBe('skipped-locked');
    // 十分に古くなれば（タイムアウトの 2 倍 + 60 秒）引き継ぐ
    await f.advance(2 * 1000 + 60_000 + 1);
    expect((await s.runNow('j')).status).toBe('ok');
    // 壊れたロックファイルも引き継ぐ
    await writeFile(join(lockDir, 'j.lock'), 'not json');
    expect((await s.runNow('j')).status).toBe('ok');
  });
});
