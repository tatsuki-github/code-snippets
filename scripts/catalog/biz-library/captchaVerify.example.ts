import { verifyCaptcha } from './captchaVerify';

// 問い合わせフォームの POST（Turnstile のウィジェットが cf-turnstile-response を付ける）
export async function onContactSubmit(form: FormData, ip: string, env: { TURNSTILE_SECRET: string }) {
  const r = await verifyCaptcha(form.get('cf-turnstile-response') as string | null, {
    provider: 'turnstile',
    secret: env.TURNSTILE_SECRET,
    remoteIp: ip,
    expectedHostname: 'www.example.com',
  });
  if (!r.ok) return new Response('確認に失敗しました。もう一度お試しください。', { status: r.reason === 'network' ? 503 : 400 });
  return new Response('受け付けました');
}
