import { consumeMagicToken, createMagicToken, memoryMagicStore } from './magicLink';

const store = memoryMagicStore(); // 本番は DB／KV（take は DELETE ... RETURNING など原子的に）

// 「ログインリンクを送る」: 存在しないメールでも同じ応答を返す（アカウントの有無を教えない）。送信にはレート制限も付ける
const token = await createMagicToken('Taro@Example.com', store, { redirect: '/dashboard' });
const link = `https://app.example.com/auth/magic?token=${token}`; // メール本文に入れる
console.log(link);

// リンクを開いた側
const { email, redirect } = await consumeMagicToken(token, store);
console.log(email, redirect); // 'taro@example.com' '/dashboard' → ここでセッションを発行する
await consumeMagicToken(token, store).catch((e) => console.log(e.code)); // 'invalid'（2 回目は使えない）
// メールのリンクをセキュリティソフトが先に開く場合があるため、GET では確認画面を出し、POST でここの consume を呼ぶ構成が安全

// 招待リンク: payload に「許可する内容」を入れる(リンクを開いた人がロールなどを書き換えられない)
const inviteToken = await createMagicToken('new@example.com', store, { ttlSec: 72 * 3600, payload: { orgId: 'org-1', role: 'editor' } });
console.log((await consumeMagicToken(inviteToken, store)).payload); // { orgId: 'org-1', role: 'editor' }
