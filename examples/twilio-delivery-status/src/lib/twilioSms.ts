/** Twilio SMS 送信（SDK なし）。日本の携帯番号の E.164 正規化、日本語の分割数（UCS-2）見積もり、ステータスコールバックの署名検証。 */
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export class TwilioError extends Error {
  constructor(public readonly status: number, public readonly code: number | undefined, message: string) {
    super(message);
    this.name = 'TwilioError';
  }
}

/** 日本の電話番号を E.164（+81...）へ。090-1234-5678 / 09012345678 / +819012345678 を受け付ける。不正なら null。 */
export function toE164Jp(input: string): string | null {
  const s = input.normalize('NFKC').replace(/[\s\-().]/g, '');
  const m = /^\+81(\d{9,10})$/.exec(s) ?? /^0(\d{9,10})$/.exec(s);
  if (!m) return null;
  const n = m[1]!;
  return /^(?:[789]0\d{8}|[1-9]\d{8,9})$/.test(n) ? `+81${n}` : null;
}

/** 本文の分割数の見積もり。GSM-7 のみなら 160/153 文字、日本語など UCS-2 なら 70/67 文字で 1 通あたりの上限が変わる（費用は分割数に比例）。 */
export function estimateSegments(body: string): { encoding: 'GSM-7' | 'UCS-2'; length: number; segments: number } {
  const gsm = /^[A-Za-z0-9 \r\n@£$¥!"#%&'()*+,\-./:;<=>?_]*$/.test(body);
  const length = [...body].length;
  const [single, multi] = gsm ? [160, 153] : [70, 67];
  return { encoding: gsm ? 'GSM-7' : 'UCS-2', length, segments: length === 0 ? 0 : length <= single ? 1 : Math.ceil(length / multi) };
}

export type SendSmsOptions = { accountSid: string; authToken: string; from?: string; messagingServiceSid?: string; statusCallback?: string; fetchImpl?: Fetch; maxSegments?: number };
/** SMS を送る。宛先は E.164 のみ。maxSegments（既定 3）を超える本文は送らない（想定外の高額請求の防止）。 */
export async function sendSms(to: string, body: string, o: SendSmsOptions): Promise<{ sid: string; segments: number }> {
  if (!/^AC[0-9a-f]{32}$/i.test(o.accountSid)) throw new RangeError('invalid accountSid');
  if (!/^\+[1-9]\d{7,14}$/.test(to)) throw new RangeError('to must be E.164 (e.g. +819012345678)');
  if (!o.from && !o.messagingServiceSid) throw new RangeError('from or messagingServiceSid is required');
  const est = estimateSegments(body);
  if (est.segments === 0) throw new RangeError('body must not be empty');
  if (est.segments > (o.maxSegments ?? 3)) throw new RangeError(`body too long: ${est.segments} segments`);
  const form = new URLSearchParams({ To: to, Body: body });
  if (o.messagingServiceSid) form.set('MessagingServiceSid', o.messagingServiceSid);
  else form.set('From', o.from!);
  if (o.statusCallback) form.set('StatusCallback', o.statusCallback);
  const res = await (o.fetchImpl ?? (fetch as unknown as Fetch))(`https://api.twilio.com/2010-04-01/Accounts/${o.accountSid}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${o.accountSid}:${o.authToken}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const text = await res.text();
  if (!res.ok) {
    let code: number | undefined;
    try { code = (JSON.parse(text) as { code?: number }).code; } catch { /* 非 JSON */ }
    throw new TwilioError(res.status, code, `Twilio API failed: HTTP ${res.status} ${text.slice(0, 200)}`);
  }
  return { sid: (JSON.parse(text) as { sid: string }).sid, segments: est.segments };
}

/** Webhook（ステータスコールバック等）の署名検証。url は Twilio に登録した完全な URL、params は POST フォームの全項目。X-Twilio-Signature ヘッダーと比較する。 */
export async function verifyTwilioSignature(url: string, params: Record<string, string>, signature: string | null | undefined, authToken: string): Promise<boolean> {
  if (!signature || !authToken) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(authToken), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
  let expected = '';
  for (const b of mac) expected += String.fromCharCode(b);
  expected = btoa(expected);
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}
