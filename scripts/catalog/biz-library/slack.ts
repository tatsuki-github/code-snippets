/** Slack 通知（Incoming Webhook）と Block Kit の組み立て。fetch は差し替え可能。 */
/** mrkdwn で特別扱いされる & < > をエスケープする（ユーザー入力を埋め込むとき必須）。 */
export const escapeSlack = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export type Block = Record<string, unknown>;
export const header = (text: string): Block => ({ type: 'header', text: { type: 'plain_text', text: text.slice(0, 150), emoji: true } });
export const section = (mrkdwn: string): Block => ({ type: 'section', text: { type: 'mrkdwn', text: mrkdwn.slice(0, 3000) } });
export const fields = (pairs: [string, string][]): Block => ({ type: 'section', fields: pairs.slice(0, 10).map(([k, v]) => ({ type: 'mrkdwn', text: `*${escapeSlack(k)}*\n${escapeSlack(v)}`.slice(0, 2000) })) });
export const divider = (): Block => ({ type: 'divider' });
export const linkButton = (text: string, url: string): Block => {
  if (!/^https?:\/\//.test(url)) throw new RangeError('url must be http(s)');
  return { type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: text.slice(0, 75) }, url }] };
};

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
export class SlackError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'SlackError';
  }
}
/** Webhook URL が https://hooks.slack.com/ 以外なら送信しない（SSRF／誤設定対策）。blocks は 50 個まで。 */
export async function postToSlack(webhookUrl: string, message: { text: string; blocks?: Block[] }, fetchImpl?: Fetch): Promise<void> {
  const u = new URL(webhookUrl);
  if (u.protocol !== 'https:' || u.hostname !== 'hooks.slack.com') throw new RangeError('webhookUrl must be https://hooks.slack.com/...');
  if ((message.blocks?.length ?? 0) > 50) throw new RangeError('too many blocks (max 50)');
  const res = await (fetchImpl ?? (fetch as unknown as Fetch))(webhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(message) });
  if (!res.ok) throw new SlackError(res.status, `Slack webhook failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
}
