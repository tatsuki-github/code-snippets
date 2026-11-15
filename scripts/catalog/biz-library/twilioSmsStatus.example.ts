import { readTwilioSmsStatus, decideTwilioSmsStatus, type SmsStatus } from './twilioSmsStatus';

// ステータスコールバック（StatusCallback の URL）の受け口。署名・アカウント・状態を検証してから反映する
const lastStatus = new Map<string, SmsStatus>(); // 実際は DB の送信記録
export async function handleTwilioStatus(request: Request): Promise<Response> {
  const update = await readTwilioSmsStatus(await request.text(), request.headers.get('X-Twilio-Signature'), {
    publicUrl: 'https://example.com/twilio/status', // Twilio に登録した URL と完全に同じ文字列
    authToken: process.env.TWILIO_AUTH_TOKEN!,
    accountSid: process.env.TWILIO_ACCOUNT_SID!,
  }).catch(() => null);
  if (!update) return new Response('forbidden', { status: 403 });
  const decision = decideTwilioSmsStatus(lastStatus.get(update.messageSid), update.status);
  if (decision === 'apply') lastStatus.set(update.messageSid, update.status);
  if (decision === 'conflict') console.warn('終端状態が食い違っています', update);
  return new Response(null, { status: 204 }); // 無視・競合でも 2xx を返して再送させない
}

console.log(decideTwilioSmsStatus('delivered', 'sent')); // ignore（遅れて届いた途中状態）
console.log(decideTwilioSmsStatus('delivered', 'undelivered')); // conflict
