/** LINE Messaging API の最小クライアント: Webhook イベントの取り出し、返信/プッシュ、5000 文字・5 件制限に合わせた分割。署名検証は webhookSignature.ts の verifyLineSignature を使う。 */
export type LineTextMessage = { type: 'text'; text: string };
export type LineEvent = { type: string; replyToken?: string; source?: { type: string; userId?: string; groupId?: string }; message?: { type: string; id: string; text?: string }; timestamp?: number; webhookEventId?: string; deliveryContext?: { isRedelivery: boolean } };

/** テキストメッセージのイベントだけを返す（再送・重複は除外しない）。再送は deliveryContext.isRedelivery で判別し、webhookEventId で冪等化すること。 */
export function textEvents(body: { events?: LineEvent[] }): (LineEvent & { replyToken: string; message: { type: 'text'; id: string; text: string } })[] {
  return (body.events ?? []).filter((e): e is LineEvent & { replyToken: string; message: { type: 'text'; id: string; text: string } } => e.type === 'message' && e.message?.type === 'text' && typeof e.message.text === 'string' && !!e.replyToken);
}

/** 長文を 5000 文字以内へ、改行→文末→強制の順で分割する（1 回の送信は最大 5 メッセージ）。 */
export function splitLineText(text: string, maxChars = 5000): LineTextMessage[] {
  if (!Number.isSafeInteger(maxChars) || maxChars < 1) throw new RangeError('maxChars must be a positive integer');
  const out: LineTextMessage[] = [];
  let start = 0;
  while (start < text.length) {
    if (text.length - start <= maxChars) {
      out.push({ type: 'text', text: text.slice(start) });
      break;
    }
    let end = start + maxChars;
    if (/[\uD800-\uDBFF]/.test(text[end - 1]) && /[\uDC00-\uDFFF]/.test(text[end])) end--;
    if (end === start) throw new RangeError('maxChars is too small for a UTF-16 surrogate pair');
    const window = text.slice(start, end);
    let cut = window.lastIndexOf('\n');
    if (cut < maxChars / 2) cut = Math.max(window.lastIndexOf('。'), window.lastIndexOf('！'), window.lastIndexOf('？')) + 1;
    if (cut < maxChars / 2) cut = window.length;
    const part = window.slice(0, cut);
    out.push({ type: 'text', text: part.trimEnd() || part });
    start += cut;
    while (text[start] === '\n') start++;
  }
  return out;
}

export type LineFetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean; status: number; headers?: Pick<Headers, 'get'>; text(): Promise<string>;
}>;
export class LineApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly acceptedRequestId?: string) {
    super(message);
    this.name = 'LineApiError';
  }
}
async function post(path: string, body: unknown, token: string, f?: LineFetch, retryKey?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  if (retryKey) headers['X-Line-Retry-Key'] = retryKey; // push の再試行で二重送信しないための UUID
  const res = await (f ?? fetch)(`https://api.line.me${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.ok) {
    const accepted = res.status === 409 ? res.headers?.get('x-line-accepted-request-id') : null;
    const detail = accepted ? '' : (await res.text()).slice(0, 200);
    throw new LineApiError(res.status, `LINE API ${path} failed: HTTP ${res.status} ${detail}`, accepted ?? undefined);
  }
}
/** replyToken は 1 回限り・有効期間が短い。受信後すぐに返信する。 */
export const replyText = (replyToken: string, text: string, token: string, f?: LineFetch) => post('/v2/bot/message/reply', { replyToken, messages: splitLineText(text).slice(0, 5) }, token, f);
export const pushText = (to: string, text: string, token: string, o: { f?: LineFetch; retryKey?: string } = {}) => post('/v2/bot/message/push', { to, messages: splitLineText(text).slice(0, 5) }, token, o.f, o.retryKey);
