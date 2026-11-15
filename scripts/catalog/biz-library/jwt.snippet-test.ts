import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { JwtError, signJwt, verifyJwt } from './jwt';

const SECRET = 'x'.repeat(40);
const b64u = (b: Buffer) => b.toString('base64url');

describe('jwt', () => {
  it('Node の HMAC と同じ署名を生成し、検証できる', async () => {
    const t = await signJwt({ sub: 'u1' }, SECRET, { now: 1_700_000_000_000, expiresInSec: 60 });
    const [h, p, s] = t.split('.');
    expect(s).toBe(b64u(createHmac('sha256', SECRET).update(`${h}.${p}`).digest()));
    expect(JSON.parse(Buffer.from(p!, 'base64url').toString())).toMatchObject({ sub: 'u1', iat: 1_700_000_000, exp: 1_700_000_060 });
    expect((await verifyJwt(t, SECRET, { now: 1_700_000_030_000 })).sub).toBe('u1');
  });
  const code = async (p: Promise<unknown>) => p.then(() => 'ok', (e) => (e as JwtError).code);
  it('改ざん・期限切れ・nbf・iss/aud 違い・弱い鍵を拒否する', async () => {
    const t = await signJwt({ sub: 'u1', iss: 'a', aud: 'x' }, SECRET, { now: 1_000_000_000_000, expiresInSec: 10, notBeforeSec: 5 });
    expect(await code(verifyJwt(t, SECRET, { now: 1_000_000_007_000 }))).toBe('ok');
    expect(await code(verifyJwt(t, SECRET, { now: 1_000_000_002_000 }))).toBe('not_yet_valid');
    expect(await code(verifyJwt(t, SECRET, { now: 1_000_000_010_000 }))).toBe('expired');
    expect(await code(verifyJwt(t, SECRET, { now: 1_000_000_007_000, clockToleranceSec: 5, issuer: 'b' }))).toBe('bad_issuer');
    expect(await code(verifyJwt(t, SECRET, { now: 1_000_000_007_000, audience: 'y' }))).toBe('bad_audience');
    expect(await code(verifyJwt(t, 'y'.repeat(40), { now: 1_000_000_007_000 }))).toBe('bad_signature');
    expect(await code(signJwt({}, 'short'))).toBe('weak_secret');
    const [h, , s] = t.split('.');
    const forged = b64u(Buffer.from(JSON.stringify({ sub: 'admin', iss: 'a', aud: 'x' })));
    expect(await code(verifyJwt(`${h}.${forged}.${s}`, SECRET, { now: 1_000_000_007_000 }))).toBe('bad_signature');
  });
  it('alg=none / HS512 / 署名なし / 壊れたトークンを拒否する', async () => {
    const none = `${b64u(Buffer.from('{"alg":"none"}'))}.${b64u(Buffer.from('{"sub":"admin"}'))}.`;
    expect(await code(verifyJwt(none, SECRET))).toBe('malformed');
    const hs512 = `${b64u(Buffer.from('{"alg":"HS512"}'))}.${b64u(Buffer.from('{"sub":"a"}'))}.xxxx`;
    expect(await code(verifyJwt(hs512, SECRET))).toBe('bad_algorithm');
    // crit の拡張は理解できないので、署名が正しくても受け付けない
    const head = b64u(Buffer.from('{"alg":"HS256","crit":["exp"],"exp":1}'));
    const body = b64u(Buffer.from(JSON.stringify({ sub: 'a', exp: 9_999_999_999 })));
    const crit = `${head}.${body}.${b64u(createHmac('sha256', SECRET).update(`${head}.${body}`).digest())}`;
    expect(await code(verifyJwt(crit, SECRET))).toBe('malformed');
    for (const bad of ['', 'a.b', 'a.b.c.d', '!!.!!.!!', `${b64u(Buffer.from('not json'))}.${b64u(Buffer.from('{}'))}.x`]) expect(await code(verifyJwt(bad, SECRET))).toMatch(/malformed|bad_algorithm/);
  });
  it('requireExp: exp の無いトークンを拒否する', async () => {
    const t = await signJwt({ sub: 'u' }, SECRET);
    expect(await code(verifyJwt(t, SECRET, { requireExp: true }))).toBe('expired');
  });
});
