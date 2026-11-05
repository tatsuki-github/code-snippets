/** パスワードリセット/メール確認用のワンタイムトークンとパスワード強度チェック。DB には必ずハッシュだけを保存する。 */
const b64u = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const sha256Hex = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((x) => x.toString(16).padStart(2, '0')).join('');

export type IssuedToken = { token: string; tokenHash: string; expiresAt: number };
/** token はメールのリンクにだけ載せ、tokenHash と expiresAt を保存する。 */
export async function issueToken(ttlMs = 30 * 60 * 1000, now = Date.now()): Promise<IssuedToken> {
  const token = b64u(crypto.getRandomValues(new Uint8Array(32)));
  return { token, tokenHash: await sha256Hex(token), expiresAt: now + ttlMs };
}

export type StoredToken = { tokenHash: string; expiresAt: number; usedAt?: number | null };
export type TokenCheck = { ok: true } | { ok: false; reason: 'invalid' | 'expired' | 'used' };
/** 保存済みレコードと提示トークンを照合する。使用済み・期限切れ・不一致を区別して返す（画面には区別を出さないこと）。 */
export async function checkToken(presented: string, record: StoredToken | null | undefined, now = Date.now()): Promise<TokenCheck> {
  if (!record || typeof presented !== 'string' || presented.length < 20 || presented.length > 200) return { ok: false, reason: 'invalid' };
  const hash = await sha256Hex(presented);
  let diff = hash.length ^ record.tokenHash.length;
  for (let i = 0; i < hash.length; i++) diff |= hash.charCodeAt(i) ^ (record.tokenHash.charCodeAt(i) || 0);
  if (diff !== 0) return { ok: false, reason: 'invalid' };
  if (record.usedAt) return { ok: false, reason: 'used' };
  if (now >= record.expiresAt) return { ok: false, reason: 'expired' };
  return { ok: true };
}

export type PolicyResult = { ok: boolean; problems: string[] };
const COMMON = new Set(['password', 'password1', 'passw0rd', '12345678', '123456789', '1234567890', 'qwertyui', 'qwerty123', 'iloveyou', 'abc12345', '11111111', 'admin123', 'letmein1', 'welcome1']);
/** 長さ重視の最小ポリシー（NIST SP 800-63B の考え方）。文字種の強制はしない。 */
export function checkPasswordPolicy(password: string, context: { email?: string; name?: string } = {}, minLength = 10): PolicyResult {
  const problems: string[] = [];
  const pw = password.normalize('NFKC');
  if ([...pw].length < minLength) problems.push(`${minLength}文字以上にしてください`);
  if ([...pw].length > 128) problems.push('128文字以内にしてください');
  if (COMMON.has(pw.toLowerCase())) problems.push('よく使われるパスワードです');
  if (/^(.)\1+$/.test(pw)) problems.push('同じ文字の繰り返しは使えません');
  const lower = pw.toLowerCase();
  const local = context.email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local)) problems.push('メールアドレスを含めないでください');
  if (context.name && context.name.length >= 3 && lower.includes(context.name.toLowerCase())) problems.push('名前を含めないでください');
  return { ok: problems.length === 0, problems };
}
