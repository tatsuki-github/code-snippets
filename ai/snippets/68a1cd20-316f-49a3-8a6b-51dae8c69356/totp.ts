/** TOTP（RFC 6238）/ HOTP（RFC 4226）。Google Authenticator 等の二要素認証用。Web Crypto のみ。 */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0, value = 0, out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Uint8Array {
  const clean = text.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  const out: number[] = [];
  let bits = 0, value = 0;
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error('invalid base32 character');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
    value &= (1 << bits) - 1;
  }
  return Uint8Array.from(out);
}

/** 160bit のランダムシークレット（Base32）。ユーザーごとに暗号化して保存する。 */
export function generateTotpSecret(bytes = 20): string {
  return base32Encode(crypto.getRandomValues(new Uint8Array(bytes)));
}

type Algo = 'SHA-1' | 'SHA-256' | 'SHA-512';
export async function hotp(secret: Uint8Array, counter: number, digits = 6, algorithm: Algo = 'SHA-1'): Promise<string> {
  const msg = new ArrayBuffer(8);
  new DataView(msg).setBigUint64(0, BigInt(counter));
  const key = await crypto.subtle.importKey('raw', secret as BufferSource, { name: 'HMAC', hash: algorithm }, false, ['sign']);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const off = h[h.length - 1]! & 15;
  const bin = ((h[off]! & 0x7f) << 24) | (h[off + 1]! << 16) | (h[off + 2]! << 8) | h[off + 3]!;
  return String(bin % 10 ** digits).padStart(digits, '0');
}

export type TotpOptions = { digits?: number; stepSec?: number; algorithm?: Algo; now?: number };
export function counterAt(now: number, stepSec = 30): number {
  return Math.floor(now / 1000 / stepSec);
}
export async function totp(secretBase32: string, o: TotpOptions = {}): Promise<string> {
  return hotp(base32Decode(secretBase32), counterAt(o.now ?? Date.now(), o.stepSec), o.digits, o.algorithm);
}

/**
 * 入力コードを検証し、一致した時間ステップ（counter）を返す。不一致は null。
 * 再利用攻撃を防ぐため、呼び出し側で「最後に成功した counter 以下は拒否」して保存すること。
 */
export async function verifyTotp(secretBase32: string, code: string, o: TotpOptions & { window?: number } = {}): Promise<number | null> {
  const digits = o.digits ?? 6;
  const input = code.replace(/\s/g, '');
  if (!new RegExp(`^\\d{${digits}}$`).test(input)) return null;
  const secret = base32Decode(secretBase32);
  const current = counterAt(o.now ?? Date.now(), o.stepSec);
  const window = o.window ?? 1;
  let matched: number | null = null;
  for (let c = current - window; c <= current + window; c++) {
    if (c < 0) continue;
    const expected = await hotp(secret, c, digits, o.algorithm);
    let diff = 0; // 一致後も全ウィンドウを評価し、比較時間を一定に近づける
    for (let i = 0; i < digits; i++) diff |= expected.charCodeAt(i) ^ input.charCodeAt(i);
    if (diff === 0) matched = c;
  }
  return matched;
}

export function otpauthUri(o: { secret: string; account: string; issuer: string; digits?: number; stepSec?: number }): string {
  const label = encodeURIComponent(`${o.issuer}:${o.account}`);
  const q = new URLSearchParams({ secret: o.secret, issuer: o.issuer, algorithm: 'SHA1', digits: String(o.digits ?? 6), period: String(o.stepSec ?? 30) });
  return `otpauth://totp/${label}?${q}`;
}
