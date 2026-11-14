import { createScheduler } from './jobScheduler';

const scheduler = createScheduler(
  [
    {
      name: 'nightly-backup',
      schedule: { cron: '30 2 * * *' }, // 毎日 2:30（tzOffsetMinutes の時刻で）
      timeoutMs: 30 * 60_000,
      retries: { max: 2, backoffMs: [60_000, 5 * 60_000] }, // 失敗したら 1 分後・5 分後に再試行
      catchUp: 'run-once', // サーバーが止まっていて逃した場合、起動時に 1 回だけ実行する
      async run({ signal, log }) {
        log('backup start');
        await new Promise((resolve, reject) => {
          const t = setTimeout(resolve, 1000); // 実際は、バックアップの処理。signal が中断されたらやめる
          signal.addEventListener('abort', () => (clearTimeout(t), reject(new Error('中断されました'))));
        });
      },
    },
    { name: 'heartbeat', schedule: { everyMs: 60_000 }, overlap: 'skip', run: async () => fetch('https://example.com/ping').then(() => undefined) },
  ],
  {
    tzOffsetMinutes: 540, // 日本時間
    historyPath: './data/jobs.jsonl', // 実行の履歴（JSON Lines）
    lockDir: './data/locks', // 同じジョブが複数のプロセスで同時に動かないようにする
    onEvent: (r) => console.log(`[${r.job}] ${r.status} ${r.durationMs}ms ${r.error ?? ''}`),
  },
);
await scheduler.start();
console.log(scheduler.status());

// 終了の信号で、実行中のジョブに中断を伝え、最大 10 秒待ってから終わる
process.on('SIGTERM', async () => {
  const stillRunning = await scheduler.stop(10_000);
  process.exit(stillRunning.length ? 1 : 0);
});
