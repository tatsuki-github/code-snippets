import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { thumbprintPublicJwk } from './jwkPublicThumbprint';

const b64u = (b: Buffer) => b.toString('base64url');
const ec = (over = {}) => ({ kty: 'EC', crv: 'P-256', x: b64u(Buffer.alloc(32, 1)), y: b64u(Buffer.alloc(32, 2)), ...over });
const expectedEc = (k: { crv: string; x: string; y: string }) => b64u(createHash('sha256').update(JSON.stringify({ crv: k.crv, kty: 'EC', x: k.x, y: k.y })).digest());

describe('jwkPublicThumbprint', () => {
  it('RFC 7638 の例（RSA 公開鍵）と同じサムプリントになる', async () => {
    const key = {
      kty: 'RSA', e: 'AQAB',
      n: '0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCiFV4n3oknjhMstn64tZ_2W-5JsGY4Hc5n9yBXArwl93lqt7_RN5w6Cf0h4QyQ5v-65YGjQR0_FDW2QvzqY368QQMicAtaSqzs8KJZgnYb9c7d0zgdAZHzu6qMQvRL5hajrn1n91CbOpbISD08qNLyrdkt-bFTWhAI4vMQFh6WeZu0fM4lFd2NcRwr3XPksINHaQ-G_xBniIqbw0Ls1jF44-csFCur-kEgU8awapJzKnqDKgw',
    };
    expect(await thumbprintPublicJwk(key)).toBe('NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs');
  });
  it('EC 鍵: 必須の項目を辞書順に並べた JSON の SHA-256（base64url）になる。追加の項目（kid・use など）は影響しない', async () => {
    const k = ec();
    const t = await thumbprintPublicJwk(k);
    expect(t).toBe(expectedEc(k as never));
    expect(await thumbprintPublicJwk({ ...k, kid: 'k1', use: 'sig', alg: 'ES256' })).toBe(t);
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it('座標の長さが曲線と合わない・未対応の曲線は拒否する', async () => {
    await expect(thumbprintPublicJwk(ec({ x: b64u(Buffer.alloc(31, 1)) }))).rejects.toThrow('Invalid EC JWK coordinates');
    await expect(thumbprintPublicJwk(ec({ crv: 'P-384' }))).rejects.toThrow('Invalid EC JWK coordinates');
    await expect(thumbprintPublicJwk(ec({ crv: 'secp256k1' }))).rejects.toThrow('Invalid EC JWK coordinates');
  });
  it('RSA の整数の先頭に 0 がある（最小表現でない）鍵、base64url でない値、未対応の鍵種別は拒否する', async () => {
    await expect(thumbprintPublicJwk({ kty: 'RSA', e: 'AQAB', n: b64u(Buffer.from([0, 1, 2, 3])) })).rejects.toThrow('Nonminimal');
    await expect(thumbprintPublicJwk({ kty: 'RSA', e: 'AQAB', n: 'not base64url!' })).rejects.toThrow(SyntaxError);
    await expect(thumbprintPublicJwk({ kty: 'oct', k: 'abc' })).rejects.toThrow('Unsupported JWK key type');
  });
});
