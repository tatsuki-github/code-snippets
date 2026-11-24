import { checkCsrf, issueCsrfToken } from './csrfProtection';

const secret = 'replace-with-a-32+char-secret-from-env-0123456789';
const opts = { secret, allowedOrigins: ['https://app.example.com'] };
const sessionId = 'sess_8f2c'; // 認証済みセッションの ID

// 1) 画面を返すときにトークンを発行し、<meta name="csrf-token"> やフォームの hidden に入れる
const token = await issueCsrfToken(secret, sessionId);

// 2) 書き込みの API で検査する（フロントは fetch のヘッダー X-CSRF-Token に入れて送る）
const req = new Request('https://app.example.com/api/transfer', {
  method: 'POST',
  headers: { origin: 'https://app.example.com', 'sec-fetch-site': 'same-origin', 'x-csrf-token': token, 'content-type': 'application/json' },
  body: JSON.stringify({ amount: 1000 }),
});
console.log(await checkCsrf(req, sessionId, opts)); // { ok: true }

// ほかのサイトから自動送信されたフォーム
const attack = new Request('https://app.example.com/api/transfer', { method: 'POST', headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' } });
console.log(await checkCsrf(attack, sessionId, opts)); // { ok: false, reason: 'cross-site' } → 403 で返す
