/** Chatwork API v2 でルームへメッセージを送る。タグ（[info] [To:] 等）の無効化、メンション・情報ブロックの組み立て、Webhook 署名の検証付き。 */
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export class ChatworkError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'ChatworkError';
  }
}

/** ユーザー入力に含まれる Chatwork タグ（[To:123] [info] [code] 等）を無効化する。`[` を全角に置換するので、通知の乗っ取り（任意の人へのメンション）を防げる。 */
export const escapeChatwork = (s: string) => s.replace(/\[/g, '［').replace(/\]/g, '］');

/** 本文の組み立て。信頼できるテンプレート側だけで使い、ユーザー入力は escapeChatwork を通してから入れる。 */
export const mention = (accountId: number | string) => {
  if (!/^\d{1,12}$/.test(String(accountId))) throw new RangeError('accountId must be numeric');
  return `[To:${accountId}]`;
};
export const infoBlock = (title: string, body: string) => `[info][title]${escapeChatwork(title)}[/title]${escapeChatwork(body)}[/info]`;

export type ChatworkOptions = { token: string; fetchImpl?: Fetch };

/** メッセージ送信。roomId は数字のみ許可（パス組み立てへの注入防止）。成功時は message_id を返す。 */
export async function postChatworkMessage(roomId: number | string, body: string, o: ChatworkOptions & { selfUnread?: boolean }): Promise<string> {
  if (!o.token) throw new RangeError('token is required');
  if (!/^\d{1,12}$/.test(String(roomId))) throw new RangeError('roomId must be numeric');
  if (!body.trim()) throw new RangeError('body must not be empty');
  const form = new URLSearchParams({ body, self_unread: o.selfUnread ? '1' : '0' });
  const res = await (o.fetchImpl ?? (fetch as unknown as Fetch))(`https://api.chatwork.com/v2/rooms/${roomId}/messages`, {
    method: 'POST',
    headers: { 'X-ChatWorkToken': o.token, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const text = await res.text();
  if (!res.ok) throw new ChatworkError(res.status, `Chatwork API failed: HTTP ${res.status} ${text.slice(0, 200)}`);
  try {
    return String((JSON.parse(text) as { message_id?: string }).message_id ?? '');
  } catch {
    return '';
  }
}

const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
/** Webhook 署名の検証。tokenBase64 は Webhook 設定画面のトークン（Base64）、署名は X-ChatWorkWebhookSignature ヘッダー。rawBody は加工前の本文文字列。 */
export async function verifyChatworkSignature(rawBody: string, signature: string | null | undefined, tokenBase64: string): Promise<boolean> {
  if (!signature) return false;
  try {
    const key = await crypto.subtle.importKey('raw', fromBase64(tokenBase64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody)));
    const given = fromBase64(signature);
    if (given.length !== mac.length) return false;
    let diff = 0;
    for (let i = 0; i < mac.length; i++) diff |= mac[i]! ^ given[i]!;
    return diff === 0;
  } catch {
    return false; // Base64 として不正
  }
}
