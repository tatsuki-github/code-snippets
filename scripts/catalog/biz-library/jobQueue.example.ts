import { JobQueue } from './jobQueue';

const queue = new JobQueue(2, { retries: 3, baseDelayMs: 500 });
let calls = 0;
const result = queue.add(async () => {
  if (++calls < 3) throw new Error('一時的なエラー'); // 2 回失敗しても自動で再試行
  return 'sent';
});
console.log(await result);

process.on('SIGTERM', async () => {
  await queue.close(); // 実行中のジョブを待ってから終了
  process.exit(0);
});
