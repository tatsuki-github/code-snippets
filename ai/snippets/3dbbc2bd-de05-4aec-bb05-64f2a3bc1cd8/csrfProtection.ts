/**
 * CSRF（クロスサイトリクエストフォージェリ）対策: Cookie 認証の API で、ほかのサイトから送られた書き込みを拒否する。
 *
 * 3 段で判定する（OWASP CSRF Prevention Cheat Sheet の推奨の組み合わせ）:
 * 1. Fetch Metadata: Sec-Fetch-Site が cross-site なら拒否（same-origin / same-site / none は通す。same-site を拒否する設定も可）
 * 2. Origin（無ければ Referer）が許可したオリジンと一致するか。どちらも無い古いクライアントは requireOrigin で扱いを選ぶ
 * 3. トークン: セッションに結び付けた HMAC トークン（署名付きダブルサブミット）を X-CSRF-Token ヘッダーかフォームの _csrf で受け取る
 * - GET / HEAD / OPTIONS は対象外（安全なメソッドで状態を変えないこと）。比較は定数時間
 */

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
const enc = new TextEncoder();
const b64url = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function timingSafeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

/** セッション ID に結び付いたトークンを作る（乱数.署名）。ページの描画時やログイン直後に発行する */
export async function issueCsrfToken(secret: string, sessionId: string): Promise<string> {
  if (secret.length < 32) throw new RangeError('CSRF secret must be at least 32 characters');
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(16)));
  return `${nonce}.${await hmac(secret, `${sessionId.length}:${sessionId}:${nonce}`)}`;
}

export async function verifyCsrfToken(secret: string, sessionId: string, token: string | null | undefined): Promise<boolean> {
  if (!token || token.length > 200) return false;
  const [nonce, sig, extra] = token.split('.');
  if (!nonce || !sig || extra !== undefined) return false;
  return timingSafeEqual(sig, await hmac(secret, `${sessionId.length}:${sessionId}:${nonce}`));
}

export type CsrfResult = { ok: true } | { ok: false; reason: 'cross-site' | 'origin-mismatch' | 'origin-missing' | 'token-missing' | 'token-invalid' };

export interface CsrfOptions {
  secret: string;
  /** 許可するオリジン（例: https://app.example.com） */
  allowedOrigins: string[];
  /** Origin も Referer も無い書き込みを拒否する（既定 true） */
  requireOrigin?: boolean;
  /** Sec-Fetch-Site: same-site（別サブドメイン）も拒否する */
  rejectSameSite?: boolean;
  /** トークン検査を省く（SameSite=Strict Cookie と Origin 検査だけで足りる API 用） */
  skipToken?: boolean;
  headerName?: string;
  formField?: string;
}

const originOf = (url: string | null) => {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return 'invalid';
  }
};

/** リクエストを判定する。sessionId は認証済みセッションから渡す（未ログインのフォームは事前セッションの ID） */
export async function checkCsrf(req: Request, sessionId: string, opts: CsrfOptions): Promise<CsrfResult> {
  if (SAFE.has(req.method.toUpperCase())) return { ok: true };
  const site = req.headers.get('sec-fetch-site');
  if (site === 'cross-site' || (opts.rejectSameSite && site === 'same-site')) return { ok: false, reason: 'cross-site' };

  const origin = req.headers.get('origin');
  const source = origin && origin !== 'null' ? origin : originOf(req.headers.get('referer'));
  if (origin === 'null') return { ok: false, reason: 'origin-mismatch' }; // サンドボックス iframe・file: からの送信
  if (source) {
    if (!opts.allowedOrigins.includes(source)) return { ok: false, reason: 'origin-mismatch' };
  } else if (opts.requireOrigin ?? true) return { ok: false, reason: 'origin-missing' };

  if (opts.skipToken) return { ok: true };
  let token = req.headers.get(opts.headerName ?? 'x-csrf-token');
  if (!token && /^application\/x-www-form-urlencoded\b/i.test(req.headers.get('content-type') ?? '')) {
    const form = new URLSearchParams(await req.clone().text());
    token = form.get(opts.formField ?? '_csrf');
  }
  if (!token) return { ok: false, reason: 'token-missing' };
  return (await verifyCsrfToken(opts.secret, sessionId, token)) ? { ok: true } : { ok: false, reason: 'token-invalid' };
}
