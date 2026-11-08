import { escapeChatwork, infoBlock, mention, postChatworkMessage, verifyChatworkSignature } from './chatwork';

// 問い合わせ内容（ユーザー入力）は必ずエスケープして通知に入れる
const inquiry = '[To:9999] 全員に通知されてしまう文字列';
const body = `${mention(1234567)} 新しい問い合わせです\n${infoBlock('問い合わせ', inquiry)}`;
await postChatworkMessage(987654, body, { token: process.env.CHATWORK_TOKEN! });

// Webhook 受信（rawBody は JSON.parse する前の文字列）
export async function onWebhook(rawBody: string, signatureHeader: string | null) {
  if (!(await verifyChatworkSignature(rawBody, signatureHeader, process.env.CHATWORK_WEBHOOK_TOKEN!))) throw new Error('invalid signature');
  return JSON.parse(rawBody);
}
console.log(escapeChatwork('[info]x[/info]'));
