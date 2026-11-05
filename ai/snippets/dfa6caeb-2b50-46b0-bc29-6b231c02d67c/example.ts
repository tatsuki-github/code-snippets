import { replyText, textEvents } from './lineBot';
import { verifyLineSignature } from './webhookSignature';

export async function handleWebhook(rawBody: string, signature: string | null) {
  if (!(await verifyLineSignature(rawBody, signature, process.env.LINE_CHANNEL_SECRET ?? ''))) return new Response('bad signature', { status: 401 });
  for (const e of textEvents(JSON.parse(rawBody))) {
    await replyText(e.replyToken, `「${e.message.text}」を受け取りました`, process.env.LINE_CHANNEL_ACCESS_TOKEN ?? '');
  }
  return new Response('ok'); // 処理が重い場合は先に 200 を返し、非同期で push する
}
