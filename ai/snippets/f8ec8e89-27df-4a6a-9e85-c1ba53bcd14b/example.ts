import { createLoginThrottle } from './loginThrottle';

const throttle = createLoginThrottle({ freeAttempts: 3, lockAfter: 10, lockMs: 30 * 60_000 });

// パスワードの照合（実際は passwordHash の verify と DB）
const verifyPassword = async (email: string, password: string) => email === 'user@example.com' && password === 'correct horse battery staple';

export async function login(email: string, password: string, ip: string) {
  const gate = await throttle.check(email, ip);
  if (!gate.allowed) {
    // アカウントの有無やロックの理由は言わず、待ち時間だけ返す
    return { status: 429, body: { error: 'しばらく時間をおいてから再度お試しください', retryAfterSec: Math.ceil(gate.retryAfterMs / 1000) } };
  }
  if (!(await verifyPassword(email, password))) {
    await throttle.fail(email, ip);
    return { status: 401, body: { error: 'メールアドレスまたはパスワードが違います' } };
  }
  await throttle.succeed(email);
  return { status: 200, body: { ok: true } };
}

for (let i = 0; i < 5; i++) console.log((await login('user@example.com', 'wrong', '203.0.113.7')).status); // 401 401 401 401 429
