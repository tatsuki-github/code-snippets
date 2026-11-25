import { describe, expect, it } from 'vitest';
import { decodeUnverified, discover, JwksCache, JwtError, verifyJwt, type Jwk } from './jwksVerify';

const b64u = (b: Uint8Array | string) => Buffer.from(b).toString('base64url');
const enc = (o: unknown) => b64u(JSON.stringify(o));
const NOW = 1_780_000_000_000;
const now = () => NOW;
const sec = Math.floor(NOW / 1000);

type Alg = 'RS256' | 'ES256' | 'EdDSA' | 'PS256';
const params: Record<Alg, [RsaHashedKeyGenParams | EcKeyGenParams | Algorithm, Algorithm | EcdsaParams | RsaPssParams]> = {
  RS256: [{ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' } as RsaHashedKeyGenParams, { name: 'RSASSA-PKCS1-v1_5' }],
  PS256: [
    { name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' } as RsaHashedKeyGenParams,
    { name: 'RSA-PSS', saltLength: 32 } as RsaPssParams,
  ],
  ES256: [{ name: 'ECDSA', namedCurve: 'P-256' }, { name: 'ECDSA', hash: 'SHA-256' } as EcdsaParams],
  EdDSA: [{ name: 'Ed25519' }, { name: 'Ed25519' }],
};
async function keypair(alg: Alg, kid: string) {
  const kp = (await crypto.subtle.generateKey(params[alg][0], true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid, alg, use: 'sig' } as Jwk;
  const sign = async (claims: object, header: object = {}) => {
    const h = enc({ alg, kid, typ: 'JWT', ...header });
    const p = enc(claims);
    const s = new Uint8Array(await crypto.subtle.sign(params[alg][1], kp.privateKey, new TextEncoder().encode(`${h}.${p}`)));
    return `${h}.${p}.${b64u(s)}`;
  };
  return { jwk, sign, privateKey: kp.privateKey };
}
const base = { iss: 'https://idp.test', aud: 'app-1', sub: 'u1', iat: sec - 10, exp: sec + 300, nonce: 'n-1' };
const opts = { algorithms: ['RS256', 'ES256', 'EdDSA', 'PS256'], issuer: 'https://idp.test', audience: 'app-1', now };

describe('verifyJwt + JWKS', () => {
  it('RS256 / PS256 / ES256 / EdDSA を検証する', async () => {
    for (const alg of ['RS256', 'PS256', 'ES256', 'EdDSA'] as Alg[]) {
      const k = await keypair(alg, `k-${alg}`);
      const cache = new JwksCache(async () => ({ keys: [k.jwk] }), { now });
      const r = await verifyJwt(await k.sign(base), cache, { ...opts, nonce: 'n-1' });
      expect(r.claims.sub).toBe('u1');
    }
  });
  it('改ざん・別の鍵の署名は拒否', async () => {
    const k = await keypair('ES256', 'a');
    const other = await keypair('ES256', 'a');
    const cache = new JwksCache(async () => ({ keys: [k.jwk] }), { now });
    const t = await k.sign(base);
    const [h, , s] = t.split('.');
    await expect(verifyJwt(`${h}.${enc({ ...base, sub: 'admin' })}.${s}`, cache, opts)).rejects.toMatchObject({ code: 'signature' });
    await expect(verifyJwt(await other.sign(base), cache, opts)).rejects.toMatchObject({ code: 'signature' });
  });
  it('alg の差し替え（none・HS256・許可していないもの）を拒否', async () => {
    const k = await keypair('RS256', 'a');
    const cache = new JwksCache(async () => ({ keys: [k.jwk] }), { now });
    const none = `${enc({ alg: 'none', kid: 'a' })}.${enc(base)}.`;
    await expect(verifyJwt(none, cache, opts)).rejects.toMatchObject({ code: 'alg' });
    const hs = `${enc({ alg: 'HS256', kid: 'a' })}.${enc(base)}.${b64u('x')}`;
    await expect(verifyJwt(hs, cache, opts)).rejects.toMatchObject({ code: 'alg' });
    await expect(verifyJwt(await k.sign(base), cache, { ...opts, algorithms: ['ES256'] })).rejects.toMatchObject({ code: 'alg' });
    await expect(verifyJwt(await k.sign(base), cache, { ...opts, algorithms: [] })).rejects.toMatchObject({ code: 'alg' });
  });
  it('kid のローテーション: 知らない kid なら取り直す。間隔内は取り直さない', async () => {
    const k1 = await keypair('RS256', 'k1');
    const k2 = await keypair('RS256', 'k2');
    let current = [k1.jwk];
    let fetches = 0;
    let t = NOW;
    const cache = new JwksCache(async () => (fetches++, { keys: current }), { now: () => t, minRefetchMs: 60_000 });
    await verifyJwt(await k1.sign(base), cache, opts);
    current = [k1.jwk, k2.jwk];
    // 取得直後は取り直さないので k2 は見つからない
    await expect(verifyJwt(await k2.sign(base), cache, opts)).rejects.toMatchObject({ code: 'kid' });
    expect(fetches).toBe(1);
    t += 61_000;
    await verifyJwt(await k2.sign(base), cache, { ...opts, now: () => t });
    expect(fetches).toBe(2);
    // 知らない kid の連打でも取り直しは間隔ごと
    for (let i = 0; i < 5; i++) await expect(verifyJwt(await k2.sign(base, { kid: 'zzz' }), cache, { ...opts, now: () => t })).rejects.toBeInstanceOf(JwtError);
    expect(fetches).toBe(2);
  });
  it('期限・nbf・iat・maxAge・時計のずれ', async () => {
    const k = await keypair('EdDSA', 'a');
    const cache = new JwksCache(async () => ({ keys: [k.jwk] }), { now });
    const v = async (c: object, o: object = {}) => verifyJwt(await k.sign({ ...base, ...c }), cache, { ...opts, ...o });
    await expect(v({ exp: sec - 61 })).rejects.toMatchObject({ code: 'expired' });
    await expect(v({ exp: sec - 30 })).resolves.toBeTruthy(); // 60 秒までのずれは許す
    await expect(v({ exp: sec - 30 }, { clockToleranceSec: 0 })).rejects.toMatchObject({ code: 'expired' });
    await expect(v({ nbf: sec + 120 })).rejects.toMatchObject({ code: 'not_yet_valid' });
    await expect(v({ iat: sec + 120 })).rejects.toMatchObject({ code: 'claims' });
    await expect(v({ iat: sec - 4000 }, { maxAgeSec: 3600 })).rejects.toMatchObject({ code: 'expired' });
    await expect(v({ exp: undefined })).rejects.toThrow(/exp が無い/);
    await expect(v({ exp: '9999999999' })).rejects.toThrow(/数値ではない/);
  });
  it('iss / aud / azp / nonce / 必須の項目 / typ', async () => {
    const k = await keypair('ES256', 'a');
    const cache = new JwksCache(async () => ({ keys: [k.jwk] }), { now });
    const v = async (c: object, o: object = {}, h: object = {}) => verifyJwt(await k.sign({ ...base, ...c }, h), cache, { ...opts, ...o });
    await expect(v({ iss: 'https://evil.test' })).rejects.toMatchObject({ code: 'issuer' });
    await expect(v({ aud: 'app-2' })).rejects.toMatchObject({ code: 'audience' });
    await expect(v({ aud: ['app-2', 'app-1'], azp: 'app-2' })).rejects.toMatchObject({ code: 'audience' });
    await expect(v({ aud: ['app-2', 'app-1'], azp: 'app-1' })).resolves.toBeTruthy();
    await expect(v({}, { nonce: 'other' })).rejects.toMatchObject({ code: 'nonce' });
    await expect(v({}, { requiredClaims: ['email'] })).rejects.toThrow(/email が無い/);
    await expect(v({}, { typ: 'at+jwt' })).rejects.toThrow(/typ/);
    await expect(v({}, { typ: 'at+jwt' }, { typ: 'at+JWT' })).resolves.toBeTruthy();
    await expect(v({}, {}, { crit: ['b64'] })).rejects.toThrow(/crit/);
  });
  it('kid の無いトークン: 候補が 1 つなら使い、複数なら拒否。秘密鍵の混入も拒否', async () => {
    const k = await keypair('RS256', 'a');
    const k2 = await keypair('RS256', 'b');
    const one = new JwksCache(async () => ({ keys: [{ ...k.jwk, kid: undefined }] }), { now });
    await expect(verifyJwt(await k.sign(base, { kid: undefined }), one, opts)).resolves.toBeTruthy();
    const two = new JwksCache(async () => ({ keys: [k.jwk, k2.jwk] }), { now });
    await expect(verifyJwt(await k.sign(base, { kid: undefined }), two, opts)).rejects.toThrow(/複数/);
    const priv = (await crypto.subtle.exportKey('jwk', k.privateKey)) as Jwk;
    const leaked = new JwksCache(async () => ({ keys: [{ ...priv, kid: 'a', alg: 'RS256' }] }), { now });
    await expect(verifyJwt(await k.sign(base), leaked, opts)).rejects.toThrow(/秘密鍵/);
  });
  it('壊れたトークン', async () => {
    expect(() => decodeUnverified('a.b')).toThrow(JwtError);
    expect(() => decodeUnverified('a+b.c.d')).toThrow(/base64url/);
    expect(() => decodeUnverified(`${b64u('not json')}.${enc({})}.x`)).toThrow(/JSON/);
  });
  it('URL から JWKS を取る・Discovery の issuer と https を確かめる', async () => {
    const k = await keypair('RS256', 'a');
    const fetchFn = (async (url: string) => {
      if (url === 'https://idp.test/.well-known/openid-configuration') return Response.json({ issuer: 'https://idp.test', jwks_uri: 'https://idp.test/jwks' });
      if (url === 'https://idp.test/jwks') return Response.json({ keys: [k.jwk] });
      if (url === 'https://bad.test/.well-known/openid-configuration') return Response.json({ issuer: 'https://evil.test', jwks_uri: 'https://x' });
      return new Response('no', { status: 500 });
    }) as typeof fetch;
    const d = await discover('https://idp.test', fetchFn);
    const cache = new JwksCache(d.jwksUri, { fetch: fetchFn, now });
    await expect(verifyJwt(await k.sign(base), cache, opts)).resolves.toBeTruthy();
    await expect(discover('https://bad.test', fetchFn)).rejects.toMatchObject({ code: 'issuer' });
    await expect(new JwksCache('https://down.test/jwks', { fetch: fetchFn, now }).key({ alg: 'RS256' })).rejects.toThrow(/HTTP 500/);
  });
});
