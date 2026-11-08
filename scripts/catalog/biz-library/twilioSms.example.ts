import { estimateSegments, sendSms, toE164Jp, verifyTwilioSignature } from './twilioSms';

const to = toE164Jp('090-1234-5678'); // '+819012345678'
if (!to) throw new Error('電話番号が不正です');

console.log(estimateSegments('ご予約の確認コードは 123456 です')); // 日本語は UCS-2（70 文字で 1 通）
await sendSms(to, 'ご予約の確認コードは 123456 です', {
  accountSid: process.env.TWILIO_SID!, authToken: process.env.TWILIO_TOKEN!, messagingServiceSid: process.env.TWILIO_MSG_SERVICE!,
});

// ステータスコールバック（フォームの全項目を渡す）
export const verify = (url: string, form: Record<string, string>, header: string | null) => verifyTwilioSignature(url, form, header, process.env.TWILIO_TOKEN!);
