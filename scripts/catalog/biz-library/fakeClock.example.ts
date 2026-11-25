import { FakeClock, realClock, sleep, type Clock } from './fakeClock';

// 本番コード: 時計を受け取る（既定は本物）
async function retryFetch(fn: () => Promise<string>, clock: Clock = realClock) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i === 2) throw e;
      await sleep(clock, 1000 * 2 ** i); // 1 秒・2 秒待って再試行
    }
  }
}

// テスト: 3 秒待たずに再試行の間隔を確かめる
const clock = new FakeClock(new Date('2026-04-01T09:00:00Z'));
const calledAt: number[] = [];
const p = retryFetch(async () => {
  calledAt.push(clock.now());
  if (calledAt.length < 3) throw new Error('503');
  return 'ok';
}, clock);
await clock.tickAsync(3000);
console.log(
  await p,
  calledAt.map((t) => t - calledAt[0]!),
); // ok [0, 1000, 3000]
