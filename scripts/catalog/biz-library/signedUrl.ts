// 期限つきの署名 URL（ダウンロード・画像の配信・メールのリンク・一時的な共有）。自前のサーバー・Workers のファイル配信向け。
// - パス・メソッド・期限・任意の束縛（利用者 ID・IP・最大サイズ）を HMAC-SHA256 で署名する。クエリの順番・余分な値の追加では通らない
// - 鍵 ID つきで、鍵の入れ替え（新しい鍵で発行・古い鍵でも検証）ができる
// - 比較は定数時間。期限の上限（長すぎる URL を発行させない）を設ける
// S3 / GCS / Azure の署名 URL が使えるならそちらを使う（本体の配信をストレージに任せられる）。

export class SignedUrlError extends Error {
  constructor(
    readonly code: 'missing' | 'expired' | 'signature' | 'key' | 'binding' | 'too_long',
    message: string,
  ) {
    super(message);
  }
}

const b64url = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
}

/** 長さが違っても時間が変わらない比較 */
function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a),
    y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i % x.length] ?? 0) ^ (y[i % y.length] ?? 0);
  return d === 0;
}

export type Keys = { current: string; secrets: Record<string, string> };
const PARAMS = ['exp', 'kid', 'sig', 'b'] as const;

/** 署名する文字列: メソッド・パス・期限・鍵 ID・束縛と、署名用以外のクエリ（並べ替えた形） */
function canonical(method: string, url: URL, exp: string, kid: string, binding: string) {
  const q = [...url.searchParams].filter(([k]) => !(PARAMS as readonly string[]).includes(k)).sort(([a, av], [b, bv]) => (a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0));
  return [method.toUpperCase(), url.pathname, new URLSearchParams(q).toString(), exp, kid, binding].join('\n');
}

const bindingString = (b: Record<string, string | number> | undefined) =>
  b
    ? Object.keys(b)
        .sort()
        .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(b[k]))}`)
        .join('&')
    : '';

export type SignOptions = { expiresInSec: number; method?: string; bind?: Record<string, string | number>; maxExpiresInSec?: number; now?: () => number };

export async function signUrl(rawUrl: string, keys: Keys, o: SignOptions) {
  const max = o.maxExpiresInSec ?? 7 * 86_400;
  if (!(o.expiresInSec > 0) || o.expiresInSec > max) throw new SignedUrlError('too_long', `期限は 1〜${max} 秒`);
  const secret = keys.secrets[keys.current];
  if (!secret || secret.length < 32) throw new SignedUrlError('key', '現在の鍵が無いか短い（32 文字以上の乱数にする）');
  const url = new URL(rawUrl);
  for (const p of PARAMS) url.searchParams.delete(p);
  const exp = String(Math.floor((o.now ?? Date.now)() / 1000) + Math.floor(o.expiresInSec));
  const b = bindingString(o.bind);
  // 束縛の中身は URL に載せない（利用者 ID などを見せない）。署名にだけ入れ、検証側で同じ値を渡す。載せるのはどの項目を束縛したかだけ
  const bkeys = o.bind ? Object.keys(o.bind).sort().join(',') : '';
  const sig = await hmac(secret, canonical(o.method ?? 'GET', url, exp, keys.current, b));
  url.searchParams.set('exp', exp);
  url.searchParams.set('kid', keys.current);
  if (bkeys) url.searchParams.set('b', bkeys);
  url.searchParams.set('sig', sig);
  return url.toString();
}

export type VerifyOptions = { method?: string; bind?: Record<string, string | number>; now?: () => number; clockSkewSec?: number };

/** 検証。成功すれば期限（秒）を返す。束縛した項目は、検証側でも同じ値を渡す（ログイン中の利用者 ID など） */
export async function verifySignedUrl(rawUrl: string, keys: Keys, o: VerifyOptions = {}) {
  const url = new URL(rawUrl);
  const exp = url.searchParams.get('exp'),
    kid = url.searchParams.get('kid'),
    sig = url.searchParams.get('sig');
  if (!exp || !kid || !sig) throw new SignedUrlError('missing', '署名の項目が無い');
  if (url.searchParams.getAll('exp').length > 1 || url.searchParams.getAll('sig').length > 1) throw new SignedUrlError('signature', '署名の項目が重複');
  if (!/^\d{1,12}$/.test(exp)) throw new SignedUrlError('signature', 'exp が不正');
  const secret = Object.prototype.hasOwnProperty.call(keys.secrets, kid) ? keys.secrets[kid] : undefined;
  if (!secret) throw new SignedUrlError('key', `知らない鍵 ID: ${kid}`);
  const bkeys = (url.searchParams.get('b') ?? '').split(',').filter(Boolean);
  const given = Object.keys(o.bind ?? {}).sort();
  if (bkeys.join(',') !== given.join(',')) throw new SignedUrlError('binding', `束縛の項目が合わない（URL: ${bkeys.join(',') || 'なし'} / 検証: ${given.join(',') || 'なし'}）`);
  const expect = await hmac(secret, canonical(o.method ?? 'GET', url, exp, kid, bindingString(o.bind)));
  // 期限より先に署名を確かめる（期限切れの URL の exp を書き換えた場合も「署名が違う」になる）
  if (!safeEqual(expect, sig)) throw new SignedUrlError('signature', '署名が一致しない（URL の改ざん・別の利用者）');
  const now = Math.floor((o.now ?? Date.now)() / 1000);
  if (now > Number(exp) + (o.clockSkewSec ?? 0)) throw new SignedUrlError('expired', '有効期限切れ');
  return { expiresAt: Number(exp), kid };
}
