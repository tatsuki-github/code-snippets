/** メール送信の安全な土台: アドレス検証・ヘッダーインジェクション対策・テンプレート（HTML エスケープ）・Resend API 送信（fetch 差し替え可）。 */
export function isValidEmail(email: string): boolean {
  if (email.length > 254 || /[\s,;<>()\\]/.test(email)) return false;
  const at = email.lastIndexOf('@');
  if (at < 1) return false;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false;
  return /^(?=.{1,253}$)([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9-]{1,59})$/.test(domain);
}
/** 保存・照合用の正規化（前後空白除去・NFKC・小文字化）。 */
export const normalizeEmail = (email: string) => email.normalize('NFKC').trim().toLowerCase();

/** 件名・宛先などのヘッダー値に改行が混ざっていたら拒否（SMTP/ヘッダーインジェクション対策）。 */
export function assertSafeHeader(value: string, name = 'header'): string {
  if (/[\r\n\0]/.test(value)) throw new TypeError(`${name} must not contain line breaks`);
  return value;
}
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** {{name}} を置換する。値は HTML エスケープされる（生 HTML を入れたい場合は {{{name}}}）。未定義の変数は例外。 */
export function renderTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{\{\{\s*(\w+)\s*\}\}\}|\{\{\s*(\w+)\s*\}\}/g, (_m, raw: string | undefined, esc: string | undefined) => {
    const key = raw ?? esc!;
    if (!Object.hasOwn(vars, key)) throw new RangeError(`missing template variable: ${key}`);
    return raw ? String(vars[key]) : escapeHtml(String(vars[key]));
  });
}

export type Mail = { from: string; to: string | string[]; subject: string; html?: string; text?: string; replyTo?: string };
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export class EmailSendError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'EmailSendError';
  }
}
/** Resend で送信する。idempotencyKey を渡すとリトライしても二重送信されない。 */
export async function sendWithResend(mail: Mail, o: { apiKey: string; idempotencyKey?: string; fetchImpl?: Fetch }): Promise<{ id: string }> {
  const to = Array.isArray(mail.to) ? mail.to : [mail.to];
  if (to.length === 0 || to.length > 50 || !to.every(isValidEmail)) throw new RangeError('invalid recipient');
  if (!mail.html && !mail.text) throw new RangeError('html or text is required');
  const headers: Record<string, string> = { Authorization: `Bearer ${o.apiKey}`, 'Content-Type': 'application/json' };
  if (o.idempotencyKey) headers['Idempotency-Key'] = assertSafeHeader(o.idempotencyKey, 'idempotencyKey');
  const body = JSON.stringify({ from: assertSafeHeader(mail.from, 'from'), to, subject: assertSafeHeader(mail.subject, 'subject'), html: mail.html, text: mail.text, reply_to: mail.replyTo });
  const res = await (o.fetchImpl ?? (fetch as unknown as Fetch))('https://api.resend.com/emails', { method: 'POST', headers, body });
  const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok || !json.id) throw new EmailSendError(res.status, json.message ?? `email send failed (HTTP ${res.status})`);
  return { id: json.id };
}
