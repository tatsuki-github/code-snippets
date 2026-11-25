import { assessPassword } from './pwnedPassword';

// 会員登録・パスワード変更の API で
export async function validateNewPassword(password: string, user: { email: string; name: string }) {
  const r = await assessPassword(password, {
    userInputs: [user.email, user.name, 'example-shop'], // サービス名も含めない
    minLength: 10,
    timeoutMs: 2000,
    failOpen: true, // HIBP が落ちていても登録は止めない（未確認だったことはログに残す）
  });
  if (!r.breach.checked) console.warn('Pwned Passwords を確認できなかった');
  return r.ok ? { ok: true as const } : { ok: false as const, errors: r.messages };
}

console.log(await validateNewPassword('Password2026!', { email: 'taro@example.com', name: '山田 太郎' }));
// { ok: false, errors: ['よく使われるパスワードです', '過去に漏洩したパスワードです。別のものにしてください'] }
