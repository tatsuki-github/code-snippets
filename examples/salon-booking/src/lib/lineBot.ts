/** LINE Messaging API の最小クライアント: Webhook イベントの取り出し、返信/プッシュ、5000 文字・5 件制限に合わせた分割。署名検証は webhookSignature.ts の verifyLineSignature を使う。 */
export type LineTextMessage = { type: 'text'; text: string };
export type LineEvent = { type: string; replyToken?: string; source?: { type: string; userId?: string; groupId?: string }; message?: { type: string; id: string; text?: string }; timestamp?: number; webhookEventId?: string; deliveryContext?: { isRedelivery: boolean } };

/** テキストメッセージのイベントだけを返す（再送・重複は除外しない）。再送は deliveryContext.isRedelivery で判別し、webhookEventId で冪等化すること。 */
export function textEvents(body: { events?: LineEvent[] }): (LineEvent & { replyToken: string; message: { type: 'text'; id: string; text: string } })[] {
  return (body.events ?? []).filter((e): e is LineEvent & { replyToken: string; message: { type: 'text'; id: string; text: string } } => e.type === 'message' && e.message?.type === 'text' && typeof e.message.text === 'string' && !!e.replyToken);
}

/** 長文を 5000 文字以内へ、改行→文末→強制の順で分割する（1 回の送信は最大 5 メッセージ）。 */
export function splitLineText(text: string, maxChars = 5000): LineTextMessage[] {
  const out: LineTextMessage[] = [];
  let rest = [...text];
  while (rest.length > 0) {
    if (rest.length <= maxChars) {
      out.push({ type: 'text', text: rest.join('') });
      break;
    }
    const window = rest.slice(0, maxChars);
    let cut = window.lastIndexOf('\n');
    if (cut < maxChars / 2) cut = Math.max(window.lastIndexOf('。'), window.lastIndexOf('！'), window.lastIndexOf('？')) + 1;
    if (cut < maxChars / 2) cut = maxChars;
    out.push({ type: 'text', text: rest.slice(0, cut).join('').trimEnd() || rest.slice(0, cut).join('') });
    rest = rest.slice(cut);
    while (rest[0] === '\n') rest.shift();
  }
  return out;
}

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
export class LineApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'LineApiError';
  }
}
async function post(path: string, body: unknown, token: string, f?: Fetch, retryKey?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  if (retryKey) headers['X-Line-Retry-Key'] = retryKey; // push の再試行で二重送信しないための UUID
  const res = await (f ?? (fetch as unknown as Fetch))(`https://api.line.me${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.ok) throw new LineApiError(res.status, `LINE API ${path} failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
}
/** replyToken は 1 回限り・有効期間が短い。受信後すぐに返信する。 */
export const replyText = (replyToken: string, text: string, token: string, f?: Fetch) => post('/v2/bot/message/reply', { replyToken, messages: splitLineText(text).slice(0, 5) }, token, f);
export const pushText = (to: string, text: string, token: string, o: { f?: Fetch; retryKey?: string } = {}) => post('/v2/bot/message/push', { to, messages: splitLineText(text).slice(0, 5) }, token, o.f, o.retryKey);
