import { LockBusyError, MemoryLockStore, isStaleToken, withLock } from './leaseLock';

const store = new MemoryLockStore(); // 本番は Redis / DB 用の LockStore を実装して差し替える
let clock = 0;
const now = () => clock;

// 日次の集計ジョブ: 同時に 2 台が動いても 1 台だけが実行する
const job = (owner: string) =>
  withLock(store, 'job:daily-report', owner, 30_000, async ({ lease, assertHeld }) => {
    assertHeld(); // 長い処理の途中で期限切れを確かめる
    return `${owner} が token=${lease.token} で実行`;
  }, now);

console.log(await job('server-a'));
await withLock(store, 'job:daily-report', 'server-b', 30_000, async () => {
  await job('server-c').catch((e) => console.log(e instanceof LockBusyError)); // true
}, now);

// 下流でのフェンシング: 古い token の書き込みを拒否する
console.log(isStaleToken(5, 4)); // true
