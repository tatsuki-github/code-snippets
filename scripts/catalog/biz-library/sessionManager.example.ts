import { createSessionManager } from './sessionManager';

// 無操作 30 分・ログインから最長 12 時間（保存先は本番では Redis / DB の SessionStore 実装に差し替える）
const sessions = createSessionManager({ idleMs: 30 * 60_000, absoluteMs: 12 * 3600_000 });

// ログイン成功時
const { id, session } = await sessions.create('user_42', { role: 'member' }, 'Mozilla/5.0 ...');
const setCookie = sessions.cookie(id, session); // __Host-sid=...; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=43200

// 各リクエストで
const req = new Request('https://app.example.com/api/me', { headers: { cookie: setCookie.split(';')[0]! } });
const sid = sessions.idFromCookieHeader(req.headers.get('cookie'));
const current = await sessions.read(sid);
if (current) await sessions.touch(sid!, current);
console.log(current?.userId); // user_42

// 管理者に昇格したら ID を作り直す（新しい Cookie を返す）
const rotated = await sessions.rotate(sid!, { role: 'admin' });
console.log(rotated && sessions.cookie(rotated.id, rotated.session));

// パスワードを変えたら、今の端末以外をログアウト
console.log(await sessions.destroyAllForUser('user_42', rotated?.id)); // 1（古い ID の分）
