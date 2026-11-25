import { describe, expect, it } from 'vitest';
import { FakeClock, FakeClockError, sleep } from './fakeClock';

describe('FakeClock', () => {
  it('予定時刻・登録順に実行し、tick の終わりまで時刻を進める', () => {
    const c = new FakeClock(1000);
    const log: string[] = [];
    c.setTimeout(() => log.push(`b@${c.now()}`), 20);
    c.setTimeout(() => log.push(`a@${c.now()}`), 10);
    c.setTimeout(() => log.push(`a2@${c.now()}`), 10);
    c.setTimeout(() => log.push(`late@${c.now()}`), 31);
    expect(c.tick(30)).toBe(3);
    expect(log).toEqual(['a@1010', 'a2@1010', 'b@1020']);
    expect(c.now()).toBe(1030);
    expect(c.pending).toBe(1);
    c.tick(1);
    expect(log.at(-1)).toBe('late@1031');
  });
  it('実行中に登録したタイマーも範囲内なら同じ tick で実行する。0 ms・負の値はすぐ', () => {
    const c = new FakeClock();
    const log: number[] = [];
    c.setTimeout(() => {
      log.push(c.now());
      c.setTimeout(() => log.push(c.now()), 5);
      c.setTimeout(() => log.push(c.now()), -1);
    }, 5);
    c.tick(10);
    expect(log).toEqual([5, 5, 10]);
  });
  it('setInterval は間隔ごと。clearInterval で止まる', () => {
    const c = new FakeClock();
    let n = 0;
    const id = c.setInterval(() => {
      n++;
      if (n === 3) c.clearInterval(id);
    }, 100);
    c.tick(1000);
    expect(n).toBe(3);
    expect(c.pending).toBe(0);
    expect(() => c.setInterval(() => {}, 0)).toThrow(FakeClockError);
  });
  it('clearTimeout した分は実行しない', () => {
    const c = new FakeClock();
    let hit = false;
    const id = c.setTimeout(() => (hit = true), 10);
    c.clearTimeout(id);
    c.tick(100);
    expect(hit).toBe(false);
  });
  it('runAll は 1 回きりのタイマーを全部実行し、setInterval だけになったら止まる', () => {
    const c = new FakeClock();
    let ticks = 0;
    c.setInterval(() => ticks++, 10);
    const log: number[] = [];
    c.setTimeout(() => log.push(c.now()), 25);
    c.setTimeout(() => log.push(c.now()), 100);
    c.runAll();
    expect(log).toEqual([25, 100]);
    // 100 ms 時点は setTimeout（先に登録）が先に動き、その後は setInterval だけなので止まる（10,20,…,90 の 9 回）
    expect(ticks).toBe(9);
  });
  it('無限に再登録するコードは上限で止めて理由を出す', () => {
    const c = new FakeClock(0, { loopLimit: 50 });
    const loop = () => c.setTimeout(loop, 0);
    loop();
    expect(() => c.tick(1)).toThrow(/50 回/);
  });
  it('tickAsync は await を挟む処理も順に進める', async () => {
    const c = new FakeClock();
    const log: number[] = [];
    const job = (async () => {
      for (let i = 0; i < 3; i++) {
        await sleep(c, 100);
        await Promise.resolve();
        log.push(c.now());
      }
    })();
    await c.tickAsync(300);
    await job;
    expect(log).toEqual([100, 200, 300]);
    // 同期の tick では 2 回目以降の登録が await の後なので進まない
    const c2 = new FakeClock();
    const log2: number[] = [];
    void (async () => {
      await sleep(c2, 100);
      log2.push(c2.now());
      await sleep(c2, 100);
      log2.push(c2.now());
    })();
    c2.tick(300);
    await Promise.resolve();
    expect(log2.length).toBeLessThan(2);
  });
  it('next と setSystemTime', () => {
    const c = new FakeClock(new Date('2026-01-01T00:00:00Z'));
    c.setTimeout(() => {}, 5000);
    expect(c.next()).toBe(true);
    expect(c.date().toISOString()).toBe('2026-01-01T00:00:05.000Z');
    expect(c.next()).toBe(false);
    c.setSystemTime(0);
    expect(c.now()).toBe(0);
    expect(() => c.tick(-1)).toThrow(FakeClockError);
  });
});
