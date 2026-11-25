import { holdsFor, waitForStable, waitUntil } from './waitUntil';

// 疑似的な非同期処理（本来はキュー・メール・DB）
const outbox: { to: string; subject: string }[] = [];
setTimeout(() => outbox.push({ to: 'a@example.com', subject: 'ご注文ありがとうございます' }), 120);

// 1. メールが届くまで待ち、届いたメールを受け取る
const mail = await waitUntil(() => outbox.find((m) => m.to === 'a@example.com'), { timeoutMs: 3000, message: '注文確認メール' });
console.log(mail.subject);

// 2. 例外を投げる確認（expect）もそのまま使える。最後の失敗理由がタイムアウトの説明に入る
await waitUntil(
  async () => {
    if (outbox.length !== 1) throw new Error(`件数 ${outbox.length}`);
    return true;
  },
  { intervalMs: 20, backoff: 1.5, maxIntervalMs: 500 },
);

// 3. 二重送信が起きないこと（500 ms の間ずっと 1 件のまま）
await holdsFor(() => outbox.length === 1, {
  durationMs: 500,
  message: '二重送信',
});

// 4. 一覧の件数が増えなくなるまで
console.log(await waitForStable(() => outbox.length, { stableMs: 200 }));
