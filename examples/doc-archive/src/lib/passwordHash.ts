import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/** scrypt によるパスワードハッシュ（Node 標準のみ）。保存形式: scrypt$N$r$p$salt(b64)$hash(b64)。 */
const DEFAULTS = { N: 2 ** 15, r: 8, p: 1, keyLen: 32, saltLen: 16 };
const MAX_PASSWORD_CHARS = 1024; // 巨大入力による CPU/メモリ消費の防止
const MAX_N = 2 ** 20;

function derive(password: string, salt: Buffer, keyLen: number, o: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, keyLen, { ...o, maxmem: 256 * (o.N as number) * (o.r as number) }, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string, params: Partial<typeof DEFAULTS> = {}): Promise<string> {
  if (typeof password !== 'string' || password.length === 0 || password.length > MAX_PASSWORD_CHARS) throw new RangeError('invalid password length');
  const { N, r, p, keyLen, saltLen } = { ...DEFAULTS, ...params };
  const salt = randomBytes(saltLen);
  const key = await derive(password, salt, keyLen, { N, r, p });
  return ['scrypt', N, r, p, salt.toString('base64'), key.toString('base64')].join('$');
}

type Parsed = { N: number; r: number; p: number; salt: Buffer; key: Buffer };
function parse(stored: string): Parsed | null {
  const m = /^scrypt\$(\d+)\$(\d+)\$(\d+)\$([A-Za-z0-9+/]+=*)\$([A-Za-z0-9+/]+=*)$/.exec(stored);
  if (!m) return null;
  const N = Number(m[1]), r = Number(m[2]), p = Number(m[3]);
  const salt = Buffer.from(m[4]!, 'base64'), key = Buffer.from(m[5]!, 'base64');
  const powerOfTwo = N >= 2 && (N & (N - 1)) === 0;
  if (!powerOfTwo || N > MAX_N || r < 1 || r > 32 || p < 1 || p > 16 || salt.length < 8 || key.length < 16) return null;
  return { N, r, p, salt, key };
}

/** 保存値が壊れている・形式不明の場合も例外にせず false を返す。 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (typeof password !== 'string' || password.length === 0 || password.length > MAX_PASSWORD_CHARS) return false;
  const parsed = parse(stored);
  if (!parsed) return false;
  const key = await derive(password, parsed.salt, parsed.key.length, { N: parsed.N, r: parsed.r, p: parsed.p });
  return key.length === parsed.key.length && timingSafeEqual(key, parsed.key);
}

/** ログイン成功時に呼び、true なら新しいパラメーターで再ハッシュして保存する。 */
export function needsRehash(stored: string, target: Partial<typeof DEFAULTS> = {}): boolean {
  const parsed = parse(stored);
  const t = { ...DEFAULTS, ...target };
  return !parsed || parsed.N < t.N || parsed.r < t.r || parsed.p < t.p;
}
