/** Cookie のパース/生成と HMAC 署名 Cookie（Web Crypto のみ）。属性の安全な既定値と __Host- 規則の検証つき。 */
export type CookieOptions = {
  maxAgeSec?: number;
  expires?: Date;
  path?: string;
  domain?: string;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'Strict' | 'Lax' | 'None';
};

const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

export function parseCookies(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = Object.create(null);
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const name = part.slice(0, i).trim();
    let value = part.slice(i + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) value = value.slice(1, -1);
    if (name in out) continue; // 同名が複数ある場合は最初の値を採用
    try {
      out[name] = decodeURIComponent(value);
    } catch {
      out[name] = value;
    }
  }
  return out;
}

export function serializeCookie(name: string, value: string, o: CookieOptions = {}): string {
  if (!TOKEN.test(name)) throw new TypeError('invalid cookie name');
  const opts: Required<Pick<CookieOptions, 'path' | 'httpOnly' | 'secure' | 'sameSite'>> & CookieOptions = { path: '/', httpOnly: true, secure: true, sameSite: 'Lax', ...o };
  if (opts.sameSite === 'None' && !opts.secure) throw new TypeError('SameSite=None requires Secure');
  if (name.startsWith('__Secure-') && !opts.secure) throw new TypeError('__Secure- prefix requires Secure');
  if (name.startsWith('__Host-') && (!opts.secure || opts.path !== '/' || opts.domain)) throw new TypeError('__Host- prefix requires Secure, Path=/ and no Domain');
  for (const v of [opts.path, opts.domain]) if (v !== undefined && /[;\r\n]/.test(v)) throw new TypeError('invalid cookie attribute');
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path}`];
  if (opts.domain) parts.push(`Domain=${opts.domain}`);
  if (opts.maxAgeSec !== undefined) parts.push(`Max-Age=${Math.trunc(opts.maxAgeSec)}`);
  if (opts.expires) parts.push(`Expires=${opts.expires.toUTCString()}`);
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.secure) parts.push('Secure');
  parts.push(`SameSite=${opts.sameSite}`);
  return parts.join('; ');
}

export function clearCookie(name: string, o: Pick<CookieOptions, 'path' | 'domain' | 'secure' | 'sameSite' | 'httpOnly'> = {}): string {
  return serializeCookie(name, '', { ...o, maxAgeSec: 0, expires: new Date(0) });
}

const enc = new TextEncoder();
const toHex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
const key = (secret: string, usage: 'sign' | 'verify') => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);

/** 値に HMAC 署名を付ける。形式: value.signature(hex)。改ざん検知のみで暗号化はしない（機密値は入れない）。 */
export async function signValue(value: string, secret: string): Promise<string> {
  return `${value}.${toHex(await crypto.subtle.sign('HMAC', await key(secret, 'sign'), enc.encode(value)))}`;
}
export async function unsignValue(signed: string, secret: string): Promise<string | null> {
  const i = signed.lastIndexOf('.');
  if (i < 0) return null;
  const sig = signed.slice(i + 1);
  if (!/^[0-9a-f]{64}$/.test(sig)) return null;
  const value = signed.slice(0, i);
  return (await crypto.subtle.verify('HMAC', await key(secret, 'verify'), fromHex(sig), enc.encode(value))) ? value : null;
}
