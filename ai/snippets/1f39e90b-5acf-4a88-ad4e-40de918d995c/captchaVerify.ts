/**
 * CAPTCHA のサーバー側検証（Cloudflare Turnstile / Google reCAPTCHA v2・v3 / hCaptcha の siteverify）。
 * フォームの送信時に、ブラウザが付けたトークンを必ずサーバーで検証する。fetch は差し替え可能。外部ライブラリ不要。
 */
export type CaptchaProvider = 'turnstile' | 'recaptcha' | 'hcaptcha';
export const SITEVERIFY_URL: Record<CaptchaProvider, string> = {
  turnstile: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
  recaptcha: 'https://www.google.com/recaptcha/api/siteverify',
  hcaptcha: 'https://api.hcaptcha.com/siteverify',
};
export type CaptchaOptions = {
  provider: CaptchaProvider;
  secret: string;
  /** 利用者の IP（任意。プロキシ越しなら信頼できるヘッダーから） */
  remoteIp?: string;
  /** 期待するホスト名（別サイトで発行されたトークンの使い回しを防ぐ） */
  expectedHostname?: string;
  /** 期待するアクション名（reCAPTCHA v3 / Turnstile の action） */
  expectedAction?: string;
  /** reCAPTCHA v3 の最低スコア（0〜1）。既定 0.5 */
  minScore?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};
export type CaptchaResult =
  | { ok: true; score?: number; hostname?: string; action?: string }
  | { ok: false; reason: 'missing_token' | 'rejected' | 'hostname_mismatch' | 'action_mismatch' | 'low_score' | 'network' | 'bad_response'; errorCodes?: string[] };

/** 検証に失敗したら閉じる（fail closed）。ネットワーク障害のときに通すかどうかは呼び出し側が reason を見て決める */
export async function verifyCaptcha(token: string | null | undefined, o: CaptchaOptions): Promise<CaptchaResult> {
  if (!token || typeof token !== 'string' || token.length > 4096) return { ok: false, reason: 'missing_token' };
  if (!o.secret) throw new Error('secret が空です');
  const body = new URLSearchParams({ secret: o.secret, response: token });
  if (o.remoteIp) body.set('remoteip', o.remoteIp);
  let json: Record<string, unknown>;
  try {
    const res = await (o.fetchImpl ?? fetch)(SITEVERIFY_URL[o.provider], {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(o.timeoutMs ?? 5000),
    });
    if (!res.ok) return { ok: false, reason: 'network' };
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    return { ok: false, reason: 'network' };
  }
  if (typeof json !== 'object' || json === null || typeof json.success !== 'boolean') return { ok: false, reason: 'bad_response' };
  const codes = Array.isArray(json['error-codes']) ? (json['error-codes'] as unknown[]).map(String) : undefined;
  if (!json.success) return { ok: false, reason: 'rejected', errorCodes: codes };
  const hostname = typeof json.hostname === 'string' ? json.hostname : undefined;
  const action = typeof json.action === 'string' ? json.action : undefined;
  const score = typeof json.score === 'number' ? json.score : undefined;
  if (o.expectedHostname && hostname?.toLowerCase() !== o.expectedHostname.toLowerCase()) return { ok: false, reason: 'hostname_mismatch' };
  if (o.expectedAction && action !== o.expectedAction) return { ok: false, reason: 'action_mismatch' };
  if (score !== undefined && score < (o.minScore ?? 0.5)) return { ok: false, reason: 'low_score' };
  return { ok: true, score, hostname, action };
}
