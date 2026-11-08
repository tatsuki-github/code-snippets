/** パスキー（WebAuthn）のサーバー側: チャレンジ生成・登録レスポンスの検証（公開鍵の取り出し）・認証レスポンスの検証（署名・signCount）。ES256 / RS256 対応、attestation は検証しない（'none' 相当で運用するパスキー向け）。Web 標準 API のみ。 */
export class WebAuthnError extends Error {
  constructor(public readonly code: 'bad_client_data' | 'bad_challenge' | 'bad_origin' | 'bad_rp_id' | 'user_not_present' | 'user_not_verified' | 'bad_signature' | 'cloned' | 'unsupported' | 'malformed', message: string) {
    super(message);
    this.name = 'WebAuthnError';
  }
}

export const toB64u = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const fromB64u = (s: string): Uint8Array => {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(pad + '='.repeat((4 - (pad.length % 4)) % 4)), (c) => c.charCodeAt(0));
};
/** 登録・認証ごとに新しい乱数を作り、サーバー側（セッション等）に短時間だけ保存して 1 回だけ使う。 */
export const generateChallenge = (bytes = 32) => toB64u(crypto.getRandomValues(new Uint8Array(bytes)));

// --- 最小の CBOR デコーダ（定長のみ。WebAuthn の attestationObject / COSE キーに必要な範囲）
function cbor(b: Uint8Array, at = 0): [unknown, number] {
  if (at >= b.length) throw new WebAuthnError('malformed', 'cbor: unexpected end');
  const major = b[at]! >> 5, info = b[at]! & 31;
  let p = at + 1, n: number;
  if (info < 24) n = info;
  else if (info === 24) (n = b[p]!), (p += 1);
  else if (info === 25) (n = (b[p]! << 8) | b[p + 1]!), (p += 2);
  else if (info === 26) (n = ((b[p]! << 24) >>> 0) + (b[p + 1]! << 16) + (b[p + 2]! << 8) + b[p + 3]!), (p += 4);
  else if (major === 7 && info < 28) n = 0;
  else throw new WebAuthnError('malformed', 'cbor: unsupported length');
  if (Number.isNaN(n)) throw new WebAuthnError('malformed', 'cbor: truncated');
  switch (major) {
    case 0: return [n, p];
    case 1: return [-1 - n, p];
    case 2: case 3: {
      if (p + n > b.length) throw new WebAuthnError('malformed', 'cbor: truncated');
      const s = b.slice(p, p + n);
      return [major === 2 ? s : new TextDecoder().decode(s), p + n];
    }
    case 4: {
      const arr: unknown[] = [];
      for (let i = 0; i < n; i++) { const [v, np] = cbor(b, p); arr.push(v); p = np; }
      return [arr, p];
    }
    case 5: {
      const m = new Map<unknown, unknown>();
      for (let i = 0; i < n; i++) { const [k, kp] = cbor(b, p); const [v, vp] = cbor(b, kp); m.set(k, v); p = vp; }
      return [m, p];
    }
    case 7: return [info === 20 ? false : info === 21 ? true : null, p];
    default: throw new WebAuthnError('malformed', 'cbor: unsupported type');
  }
}

export type Expected = { challenge: string; origin: string | string[]; rpId: string; requireUserVerification?: boolean };
export type StoredCredential = { id: string; publicKey: JsonWebKey; alg: -7 | -257; signCount: number };

const sha256 = async (d: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', d as BufferSource));
const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

async function checkClientData(clientDataJSON: Uint8Array, type: 'webauthn.create' | 'webauthn.get', e: Expected) {
  let c: { type?: string; challenge?: string; origin?: string; crossOrigin?: boolean };
  try { c = JSON.parse(new TextDecoder().decode(clientDataJSON)); } catch { throw new WebAuthnError('bad_client_data', 'clientDataJSON is not JSON'); }
  if (c.type !== type) throw new WebAuthnError('bad_client_data', `type must be ${type}`);
  if (c.challenge !== e.challenge) throw new WebAuthnError('bad_challenge', 'challenge mismatch');
  if (!c.origin || !(Array.isArray(e.origin) ? e.origin : [e.origin]).includes(c.origin)) throw new WebAuthnError('bad_origin', `unexpected origin: ${c.origin}`);
  if (c.crossOrigin === true) throw new WebAuthnError('bad_origin', 'cross-origin requests are not allowed');
}
async function checkAuthData(authData: Uint8Array, e: Expected) {
  if (authData.length < 37) throw new WebAuthnError('malformed', 'authenticatorData too short');
  if (!equal(authData.slice(0, 32), await sha256(new TextEncoder().encode(e.rpId)))) throw new WebAuthnError('bad_rp_id', 'rpIdHash mismatch');
  const flags = authData[32]!;
  if (!(flags & 0x01)) throw new WebAuthnError('user_not_present', 'user presence flag not set');
  if (e.requireUserVerification && !(flags & 0x04)) throw new WebAuthnError('user_not_verified', 'user verification required');
  return { flags, signCount: new DataView(authData.buffer, authData.byteOffset + 33, 4).getUint32(0) };
}

/** 登録の検証。成功時は保存すべき資格情報（id・公開鍵・alg・signCount）を返す。attestation は検証しない。 */
export async function verifyRegistration(r: { clientDataJSON: string; attestationObject: string }, e: Expected): Promise<StoredCredential> {
  await checkClientData(fromB64u(r.clientDataJSON), 'webauthn.create', e);
  const [att] = cbor(fromB64u(r.attestationObject));
  const authData = att instanceof Map ? att.get('authData') : null;
  if (!(authData instanceof Uint8Array)) throw new WebAuthnError('malformed', 'attestationObject has no authData');
  const { flags, signCount } = await checkAuthData(authData, e);
  if (!(flags & 0x40)) throw new WebAuthnError('malformed', 'no attested credential data');
  const idLen = (authData[53]! << 8) | authData[54]!;
  const id = authData.slice(55, 55 + idLen);
  if (id.length !== idLen || idLen === 0) throw new WebAuthnError('malformed', 'bad credential id');
  const [cose] = cbor(authData, 55 + idLen);
  if (!(cose instanceof Map)) throw new WebAuthnError('malformed', 'bad COSE key');
  const alg = cose.get(3), kty = cose.get(1);
  if (alg === -7 && kty === 2 && cose.get(-1) === 1 && cose.get(-2) instanceof Uint8Array && cose.get(-3) instanceof Uint8Array)
    return { id: toB64u(id), alg: -7, signCount, publicKey: { kty: 'EC', crv: 'P-256', x: toB64u(cose.get(-2) as Uint8Array), y: toB64u(cose.get(-3) as Uint8Array) } };
  if (alg === -257 && kty === 3 && cose.get(-1) instanceof Uint8Array && cose.get(-2) instanceof Uint8Array)
    return { id: toB64u(id), alg: -257, signCount, publicKey: { kty: 'RSA', n: toB64u(cose.get(-1) as Uint8Array), e: toB64u(cose.get(-2) as Uint8Array) } };
  throw new WebAuthnError('unsupported', `unsupported key (alg ${String(alg)}); only ES256 and RS256`);
}

/** ECDSA 署名は DER 形式で届く。WebCrypto が求める r||s（各 32 バイト）へ変換する。 */
function derToRaw(der: Uint8Array): Uint8Array {
  if (der[0] !== 0x30) throw new WebAuthnError('malformed', 'bad DER signature');
  let p = der[1]! & 0x80 ? 2 + (der[1]! & 0x7f) : 2;
  const out = new Uint8Array(64);
  for (let i = 0; i < 2; i++) {
    if (der[p] !== 0x02) throw new WebAuthnError('malformed', 'bad DER signature');
    const len = der[p + 1]!;
    let v = der.slice(p + 2, p + 2 + len);
    p += 2 + len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    if (v.length > 32) throw new WebAuthnError('malformed', 'bad DER signature');
    out.set(v, i * 32 + 32 - v.length);
  }
  return out;
}

/** 認証（ログイン）の検証。成功時は更新後の signCount を返すので、必ず保存すること。signCount が増えない（クローン疑い）場合は 'cloned' を投げる（0 のままの認証器は許容）。 */
export async function verifyAuthentication(r: { id: string; clientDataJSON: string; authenticatorData: string; signature: string }, cred: StoredCredential, e: Expected): Promise<{ signCount: number }> {
  if (r.id !== cred.id) throw new WebAuthnError('bad_client_data', 'credential id mismatch');
  const clientData = fromB64u(r.clientDataJSON);
  await checkClientData(clientData, 'webauthn.get', e);
  const authData = fromB64u(r.authenticatorData);
  const { signCount } = await checkAuthData(authData, e);
  const signed = new Uint8Array(authData.length + 32);
  signed.set(authData);
  signed.set(await sha256(clientData), authData.length);
  const sig = fromB64u(r.signature);
  const ok = cred.alg === -7
    ? await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('jwk', cred.publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), derToRaw(sig) as BufferSource, signed as BufferSource)
    : await crypto.subtle.verify('RSASSA-PKCS1-v1_5', await crypto.subtle.importKey('jwk', cred.publicKey, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']), sig as BufferSource, signed as BufferSource);
  if (!ok) throw new WebAuthnError('bad_signature', 'signature verification failed');
  if ((signCount !== 0 || cred.signCount !== 0) && signCount <= cred.signCount) throw new WebAuthnError('cloned', 'signCount did not increase (possible cloned authenticator)');
  return { signCount };
}
