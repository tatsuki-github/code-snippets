import type { App } from './httpApp';

/** httpApp のアプリを HTTP サーバーなしでテストするクライアント。JSON の送受信・認証ヘッダー・Cookie の引き継ぎを簡略化する。画像などのバイト列・Blob・FormData の本文はそのまま送る。 */
/** body は Response#text() の結果（UTF-8 の BOM は取り除かれる）。BOM などバイト列の確認は raw.clone().arrayBuffer() を使う。 */
export type TestResponse<T = unknown> = { status: number; headers: Headers; body: T; raw: Response };
export type TestClient = {
  request<T = any>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<TestResponse<T>>;
  get<T = any>(path: string, headers?: Record<string, string>): Promise<TestResponse<T>>;
  post<T = any>(path: string, body?: unknown, headers?: Record<string, string>): Promise<TestResponse<T>>;
  put<T = any>(path: string, body?: unknown, headers?: Record<string, string>): Promise<TestResponse<T>>;
  patch<T = any>(path: string, body?: unknown, headers?: Record<string, string>): Promise<TestResponse<T>>;
  delete<T = any>(path: string, headers?: Record<string, string>): Promise<TestResponse<T>>;
  /** 以後のリクエストに Authorization: Bearer を付ける（null で解除）。 */
  setToken(token: string | null): void;
};

export function createTestClient(app: Pick<App, 'fetch'>, baseUrl = 'http://test.local'): TestClient {
  let token: string | null = null;
  const cookies = new Map<string, string>();

  async function request<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<TestResponse<T>> {
    const h = new Headers(headers);
    if (token && !h.has('authorization')) h.set('authorization', `Bearer ${token}`);
    if (cookies.size && !h.has('cookie')) h.set('cookie', [...cookies].map(([k, v]) => `${k}=${v}`).join('; '));
    // バイト列・Blob・フォームはそのまま送る(Content-Type は呼び出し側が指定。FormData は自動)。それ以外は JSON にする
    const rawBody = body instanceof Uint8Array || body instanceof ArrayBuffer || body instanceof Blob || body instanceof FormData || body instanceof URLSearchParams;
    let payload: BodyInit | undefined;
    if (body !== undefined) {
      if (rawBody) payload = body as BodyInit;
      else {
        payload = JSON.stringify(body);
        if (!h.has('content-type')) h.set('content-type', 'application/json');
      }
    }
    const raw = await app.fetch(new Request(`${baseUrl}${path}`, { method, headers: h, body: payload }));
    for (const c of raw.headers.getSetCookie()) {
      const [pair = '', ...attrs] = c.split(';');
      const eq = pair.indexOf('=');
      const name = pair.slice(0, eq).trim();
      const expired = attrs.some((a) => /^\s*max-age=0\s*$/i.test(a));
      if (expired || pair.slice(eq + 1) === '') cookies.delete(name);
      else cookies.set(name, pair.slice(eq + 1).trim());
    }
    const text = await raw.clone().text();
    let parsed: unknown = text;
    if (/json/.test(raw.headers.get('content-type') ?? '') && text) parsed = JSON.parse(text);
    return { status: raw.status, headers: raw.headers, body: parsed as T, raw };
  }

  return {
    request,
    get: (p, h) => request('GET', p, undefined, h),
    post: (p, b, h) => request('POST', p, b, h),
    put: (p, b, h) => request('PUT', p, b, h),
    patch: (p, b, h) => request('PATCH', p, b, h),
    delete: (p, h) => request('DELETE', p, undefined, h),
    setToken: (t) => void (token = t),
  };
}

/** エラー応答の形式（{ error: { code, message } }）を検証する。 */
export function expectApiError(res: TestResponse<any>, status: number, code?: string): void {
  if (res.status !== status) throw new Error(`expected status ${status} but got ${res.status}: ${JSON.stringify(res.body)}`);
  const err = res.body?.error;
  if (!err || typeof err.message !== 'string') throw new Error(`error body is malformed: ${JSON.stringify(res.body)}`);
  if (code !== undefined && err.code !== code) throw new Error(`expected error code "${code}" but got "${err.code}"`);
}
