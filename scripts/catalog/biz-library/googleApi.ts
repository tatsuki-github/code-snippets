/** Google API（Sheets / Calendar など）をサービスアカウントで呼ぶ最小クライアント。RS256 の JWT 署名 → アクセストークン取得（キャッシュ・同時取得の統合）→ googleapis.com 限定の fetch。SDK 不要。 */
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export class GoogleApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'GoogleApiError';
  }
}
export type GoogleClientOptions = {
  /** サービスアカウント JSON の client_email / private_key。private_key は環境変数で `\n` が文字列のまま入ることがあるため補正する。 */
  clientEmail: string; privateKey: string;
  scopes: string[];
  /** ドメイン全体の委任を使う場合の代理ユーザー（カレンダー等）。 */
  subject?: string;
  fetchImpl?: Fetch; now?: () => number;
};

const b64url = (bytes: Uint8Array | string) => {
  const u = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let s = '';
  for (const b of u) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
async function importPrivateKey(pem: string) {
  const body = pem.replace(/\\n/g, '\n').replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  if (!body) throw new RangeError('privateKey must be a PKCS#8 PEM ("BEGIN PRIVATE KEY")');
  return crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(body), (c) => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

export function createGoogleClient(o: GoogleClientOptions) {
  const f = o.fetchImpl ?? (fetch as unknown as Fetch);
  const now = o.now ?? Date.now;
  let key: Promise<CryptoKey> | null = null;
  let cached: { token: string; expiresAt: number } | null = null;
  let pending: Promise<string> | null = null;

  async function accessToken(): Promise<string> {
    if (cached && cached.expiresAt - 60_000 > now()) return cached.token;
    pending ??= (async () => {
      const iat = Math.floor(now() / 1000);
      const claim = { iss: o.clientEmail, scope: o.scopes.join(' '), aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600, ...(o.subject ? { sub: o.subject } : {}) };
      const input = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify(claim))}`;
      key ??= importPrivateKey(o.privateKey);
      const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await key, new TextEncoder().encode(input)));
      const res = await f('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${input}.${b64url(sig)}` }).toString(),
      });
      const text = await res.text();
      if (!res.ok) throw new GoogleApiError(res.status, `Google token request failed: HTTP ${res.status} ${text.slice(0, 200)}`);
      const j = JSON.parse(text) as { access_token: string; expires_in: number };
      cached = { token: j.access_token, expiresAt: now() + j.expires_in * 1000 };
      return j.access_token;
    })().finally(() => { pending = null; });
    return pending;
  }

  /** https://*.googleapis.com のみ許可（トークンを他のホストへ送らないため）。 */
  async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !(u.hostname === 'googleapis.com' || u.hostname.endsWith('.googleapis.com'))) throw new RangeError('url must be https://*.googleapis.com/');
    const res = await f(url, { method, headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    if (!res.ok) throw new GoogleApiError(res.status, `Google API failed: HTTP ${res.status} ${text.slice(0, 200)}`);
    return (text ? JSON.parse(text) : {}) as T;
  }
  const enc = encodeURIComponent;
  return {
    request,
    /** シートの範囲を読む（A1 記法、例: 'Sheet1!A1:D100'）。 */
    sheetsGet: (spreadsheetId: string, range: string) => request<{ values?: string[][] }>('GET', `https://sheets.googleapis.com/v4/spreadsheets/${enc(spreadsheetId)}/values/${enc(range)}`),
    /** 末尾に行を追加する。USER_ENTERED だと "=SUM(...)" が数式として解釈されるため、利用者入力は RAW（既定）で書く。 */
    sheetsAppend: (spreadsheetId: string, range: string, values: (string | number | boolean)[][], valueInputOption: 'RAW' | 'USER_ENTERED' = 'RAW') =>
      request('POST', `https://sheets.googleapis.com/v4/spreadsheets/${enc(spreadsheetId)}/values/${enc(range)}:append?valueInputOption=${valueInputOption}&insertDataOption=INSERT_ROWS`, { values }),
    /** カレンダーに予定を作る。start/end は RFC3339（例: 2026-11-10T10:00:00+09:00）。 */
    calendarInsert: (calendarId: string, event: { summary: string; start: string; end: string; description?: string; attendees?: string[] }) =>
      request<{ id: string; htmlLink: string }>('POST', `https://www.googleapis.com/calendar/v3/calendars/${enc(calendarId)}/events`, {
        summary: event.summary, description: event.description,
        start: { dateTime: event.start }, end: { dateTime: event.end },
        attendees: event.attendees?.map((email) => ({ email })),
      }),
  };
}
