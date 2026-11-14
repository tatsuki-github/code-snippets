import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { watchFolder } from './fsWatch';

// 受け渡しフォルダ（inbox/）に置かれたファイルを、書き込みが終わってから処理済みフォルダへ移す
const inbox = './inbox';
await mkdir(inbox, { recursive: true });
const watcher = watchFolder(
  inbox,
  async (files) => {
    for (const f of files) {
      console.log(`受信: ${f.path} (${f.size} バイト)`);
      await mkdir('./done', { recursive: true });
      await copyFile(f.abs, join('./done', f.path.replaceAll('/', '_'))); // 例: 取り込み・変換・アップロード
    }
  },
  {
    stableMs: 2000, // 2 秒間サイズが変わらなくなったら「書き込み完了」とみなす（大きなファイルのコピー中は待つ）
    include: ['*.csv', '*.pdf'],
    initialScan: true, // 起動前から置かれていたファイルも処理する
    onError: (e) => console.error('監視の処理でエラー:', e.message), // 1 つの失敗で監視は止まらない
  },
);

process.on('SIGINT', async () => {
  await watcher.close(); // 実行中の処理が終わるのを待つ
  process.exit(0);
});
