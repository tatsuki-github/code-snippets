import { MemoryCheckpointStore, runWithCheckpoint } from './checkpointRunner';

const store = new MemoryCheckpointStore(); // 本番は DB の表やファイルに保存して、再起動をまたぐ
const users = Array.from({ length: 1000 }, (_, i) => ({ id: `u${i}` }));

const report = await runWithCheckpoint(users, {
  id: (u) => u.id,
  process: async (u) => { /* 1 件の移行・メール送信など。再実行されても安全に */ void u; },
  store,
  concurrency: 8,
  stopAfterConsecutiveFailures: 20,
  onProgress: ({ done, total }) => { if (done % 100 === 0) console.log(`${done}/${total}`); },
});
console.log(report.succeeded, report.skipped, report.failed.length); // 再実行すると succeeded は 0、skipped が 1000
