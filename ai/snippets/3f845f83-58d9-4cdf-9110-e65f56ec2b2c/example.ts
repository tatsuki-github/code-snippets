import { MemoryTokenStore, RefreshTokens } from './refreshRotation';

const tokens = new RefreshTokens(new MemoryTokenStore()); // 本番は DB 用の TokenStore を実装する

const first = tokens.issue('user-1'); // ログイン成功時に Cookie（HttpOnly・Secure・SameSite）へ
const r = tokens.rotate(first.token); // アクセストークン更新のたびに交換
if (r.ok) console.log('新しいリフレッシュトークンを Cookie へ', r.userId);

// 古いトークンの再利用（盗用の疑い）→ 系列ごと失効。利用者は再ログイン
setTimeout(() => console.log(tokens.rotate(first.token)), 11_000); // { ok: false, reason: 'reuse_detected' }
