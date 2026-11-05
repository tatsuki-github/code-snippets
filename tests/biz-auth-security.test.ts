import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { JwtError, signJwt, verifyJwt } from '../scripts/catalog/biz-library/jwt';
import { hashPassword, needsRehash, verifyPassword } from '../scripts/catalog/biz-library/passwordHash';
import { base32Decode, base32Encode, hotp, otpauthUri, totp, verifyTotp } from '../scripts/catalog/biz-library/totp';
import { clearCookie, parseCookies, serializeCookie, signValue, unsignValue } from '../scripts/catalog/biz-library/cookies';
import { createAuthorizer, ForbiddenError } from '../scripts/catalog/biz-library/rbac';
import { buildAuthorizeUrl, buildTokenRequestBody, createPkcePair, OAuthCallbackError, parseCallback, pkceChallenge, stateMatches } from '../scripts/catalog/biz-library/oauthPkce';
import { checkPasswordPolicy, checkToken, issueToken } from '../scripts/catalog/biz-library/passwordReset';
import { verifyHmacSha256, verifyLineSignature, verifySlackSignature, verifyStripeSignature } from '../scripts/catalog/biz-library/webhookSignature';
import { createIdempotency, IdempotencyConflictError } from '../scripts/catalog/biz-library/idempotency';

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
    const [h, p, s] = t.split('.');
    const forged = b64u(Buffer.from(JSON.stringify({ sub: 'admin', iss: 'a', aud: 'x' })));
    expect(await code(verifyJwt(`${h}.${forged}.${s}`, SECRET, { now: 1_000_000_007_000 }))).toBe('bad_signature');
  });
  it('alg=none / HS512 / 署名なし / 壊れたトークンを拒否する', async () => {
    const none = `${b64u(Buffer.from('{"alg":"none"}'))}.${b64u(Buffer.from('{"sub":"admin"}'))}.`;
    expect(await code(verifyJwt(none, SECRET))).toBe('malformed');
    const hs512 = `${b64u(Buffer.from('{"alg":"HS512"}'))}.${b64u(Buffer.from('{"sub":"a"}'))}.xxxx`;
    expect(await code(verifyJwt(hs512, SECRET))).toBe('bad_algorithm');
    for (const bad of ['', 'a.b', 'a.b.c.d', '!!.!!.!!', `${b64u(Buffer.from('not json'))}.${b64u(Buffer.from('{}'))}.x`]) expect(await code(verifyJwt(bad, SECRET))).toMatch(/malformed|bad_algorithm/);
  });
  it('requireExp: exp の無いトークンを拒否する', async () => {
    const t = await signJwt({ sub: 'u' }, SECRET);
    expect(await code(verifyJwt(t, SECRET, { requireExp: true }))).toBe('expired');
  });
});

describe('passwordHash', () => {
  it('ハッシュと検証、ソルトの違い、誤パスワード', async () => {
    const a = await hashPassword('correct horse');
    const b = await hashPassword('correct horse');
    expect(a).not.toBe(b);
    expect(await verifyPassword('correct horse', a)).toBe(true);
    expect(await verifyPassword('correct horsE', a)).toBe(false);
    expect(await verifyPassword('', a)).toBe(false);
  });
  it('NFKC 正規化: 全角と半角の同じパスワードは一致する', async () => {
    expect(await verifyPassword('ＡＢＣＤ１２３４', await hashPassword('ABCD1234'))).toBe(true);
  });
  it('壊れた保存値・巨大パラメーター・長大入力は例外にせず false', async () => {
    for (const bad of ['', 'plain', 'scrypt$1$1$1$AAAA$AAAA', 'scrypt$1048577$8$1$AAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAA', 'scrypt$32768$8$1$!!$!!']) expect(await verifyPassword('x', bad)).toBe(false);
    expect(await verifyPassword('x'.repeat(5000), await hashPassword('x'))).toBe(false);
    await expect(hashPassword('x'.repeat(5000))).rejects.toThrow(RangeError);
  });
  it('needsRehash: 弱いパラメーターの旧ハッシュを検出する', async () => {
    const weak = await hashPassword('pw', { N: 2 ** 14 });
    expect(needsRehash(weak)).toBe(true);
    expect(needsRehash(await hashPassword('pw'))).toBe(false);
    expect(needsRehash('garbage')).toBe(true);
    expect(await verifyPassword('pw', weak)).toBe(true);
  });
});

describe('totp', () => {
  const secret = new TextEncoder().encode('12345678901234567890');
  it('RFC 4226 の HOTP テストベクトル', async () => {
    const expected = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
    for (let i = 0; i < 10; i++) expect(await hotp(secret, i)).toBe(expected[i]);
  });
  it('RFC 6238 の TOTP テストベクトル（SHA-1, 8桁）', async () => {
    const b32 = base32Encode(secret);
    for (const [t, code] of [[59, '94287082'], [1111111109, '07081804'], [1234567890, '89005924'], [2000000000, '69279037']] as const) expect(await totp(b32, { now: t * 1000, digits: 8 })).toBe(code);
  });
  it('base32 往復と不正文字の拒否', () => {
    for (const len of [0, 1, 2, 3, 4, 5, 10, 20]) {
      const bytes = Uint8Array.from({ length: len }, (_, i) => (i * 37 + 11) & 255);
      expect([...base32Decode(base32Encode(bytes))]).toEqual([...bytes]);
    }
    expect(base32Encode(new TextEncoder().encode('foobar'))).toBe('MZXW6YTBOI');
    expect(() => base32Decode('A1')).toThrow();
  });
  it('verifyTotp: 許容窓・形式不正・counter を返す', async () => {
    const b32 = base32Encode(secret);
    const now = 1_700_000_000_000;
    const code = await totp(b32, { now });
    expect(await verifyTotp(b32, code, { now })).toBe(Math.floor(now / 30000));
    expect(await verifyTotp(b32, code, { now: now + 30_000 })).toBe(Math.floor(now / 30000)); // 1 ステップ遅れは許容
    expect(await verifyTotp(b32, code, { now: now + 90_000 })).toBeNull();
    expect(await verifyTotp(b32, '12345', { now })).toBeNull();
    expect(await verifyTotp(b32, 'abcdef', { now })).toBeNull();
    expect(await verifyTotp(b32, code.slice(0, 3) + ' ' + code.slice(3), { now })).not.toBeNull();
  });
  it('otpauth URI', () => {
    const u = new URL(otpauthUri({ secret: 'ABC', account: 'a@b.com', issuer: 'My App' }));
    expect(u.protocol).toBe('otpauth:');
    expect(u.searchParams.get('secret')).toBe('ABC');
    expect(decodeURIComponent(u.pathname)).toContain('My App:a@b.com');
  });
});

describe('cookies', () => {
  it('parse: 複数・クォート・エンコード・同名は先勝ち・prototype 汚染なし', () => {
    const c = parseCookies('a=1; b="x y"; c=%E3%81%82; a=2; __proto__=evil');
    expect(c.a).toBe('1');
    expect(c.b).toBe('x y');
    expect(c.c).toBe('あ');
    expect(({} as Record<string, unknown>).evil).toBeUndefined();
    expect(parseCookies(null)).toEqual({});
  });
  it('serialize: 既定は HttpOnly; Secure; SameSite=Lax; Path=/', () => {
    const s = serializeCookie('sid', 'v a;l', { maxAgeSec: 60 });
    expect(s).toBe('sid=v%20a%3Bl; Path=/; Max-Age=60; HttpOnly; Secure; SameSite=Lax');
  });
  it('不正な名前・属性インジェクション・SameSite=None 単独・__Host- 違反を拒否', () => {
    expect(() => serializeCookie('bad name', 'v')).toThrow();
    expect(() => serializeCookie('a', 'v', { path: '/; Domain=evil' })).toThrow();
    expect(() => serializeCookie('a', 'v', { sameSite: 'None', secure: false })).toThrow();
    expect(() => serializeCookie('__Host-a', 'v', { domain: 'example.com' })).toThrow();
    expect(() => serializeCookie('__Host-a', 'v', { path: '/x' })).toThrow();
    expect(serializeCookie('__Host-a', 'v')).toContain('Secure');
  });
  it('clearCookie は即時失効する', () => expect(clearCookie('sid')).toMatch(/Max-Age=0.*Expires=Thu, 01 Jan 1970/));
  it('署名: 往復と改ざん検出（値・署名・別の鍵・形式違反）', async () => {
    const signed = await signValue('sess_1', 'k1');
    expect(await unsignValue(signed, 'k1')).toBe('sess_1');
    expect(await unsignValue(signed, 'k2')).toBeNull();
    expect(await unsignValue(signed.replace('sess_1', 'sess_2'), 'k1')).toBeNull();
    expect(await unsignValue(signed.slice(0, -1) + (signed.endsWith('0') ? '1' : '0'), 'k1')).toBeNull();
    expect(await unsignValue('nosig', 'k1')).toBeNull();
    expect(await unsignValue('v.zzzz', 'k1')).toBeNull();
    expect(await unsignValue(await signValue('a.b.c', 'k'), 'k')).toBe('a.b.c');
  });
});

describe('rbac', () => {
  const auth = createAuthorizer({ viewer: { permissions: ['post:read'] }, editor: { permissions: ['post:create', 'post:update'], inherits: ['viewer'] }, admin: { permissions: ['*'] }, mod: { permissions: ['comment:*'] } });
  it('継承・ワイルドカード・deny by default', () => {
    expect(auth.can(['editor'], 'post:read')).toBe(true);
    expect(auth.can(['editor'], 'post:delete')).toBe(false);
    expect(auth.can(['mod'], 'comment:delete')).toBe(true);
    expect(auth.can(['mod'], 'commentary:delete')).toBe(false); // プレフィックスの部分一致で許可されない
    expect(auth.can(['admin'], 'anything:goes')).toBe(true);
    expect(auth.can([], 'post:read')).toBe(false);
  });
  it('未知のロールや不正な権限名は例外（設定ミスを黙って許可/拒否しない）', () => {
    expect(() => auth.can(['ghost'], 'post:read')).toThrow(/unknown role/);
    expect(() => auth.can(['viewer'], 'bad permission')).toThrow(/invalid permission/);
    expect(() => createAuthorizer({ a: { permissions: [], inherits: ['b'] }, b: { permissions: [], inherits: ['a'] } }).can(['a'], 'x:y')).toThrow(/circular/);
  });
  it('assert は ForbiddenError(403)、リソース所有者判定', () => {
    try {
      auth.assert(['viewer'], 'post:create');
      throw new Error('should throw');
    } catch (e) {
      expect(e).toBeInstanceOf(ForbiddenError);
      expect((e as ForbiddenError).status).toBe(403);
    }
    expect(auth.canOnResource(['editor'], 'post', 'update', 'u1', 'u1')).toBe(true);
    expect(auth.canOnResource(['editor'], 'post', 'update', 'u1', 'u2')).toBe(false);
    expect(auth.canOnResource(['admin'], 'post', 'update', 'u1', 'u2')).toBe(true);
  });
});

describe('oauthPkce', () => {
  it('RFC 7636 の付録 B のテストベクトル', async () => {
    expect(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    await expect(pkceChallenge('short')).rejects.toThrow(RangeError);
    const p = await createPkcePair();
    expect(p.verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await pkceChallenge(p.verifier)).toBe(p.challenge);
  });
  it('認可 URL とトークン要求', () => {
    const u = new URL(buildAuthorizeUrl({ authorizeUrl: 'https://idp.example/auth', clientId: 'c', redirectUri: 'https://app/cb?x=1', scope: ['openid', 'email'], state: 's', codeChallenge: 'ch' }));
    expect(u.searchParams.get('scope')).toBe('openid email');
    expect(u.searchParams.get('redirect_uri')).toBe('https://app/cb?x=1');
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(buildTokenRequestBody({ code: 'c', redirectUri: 'r', clientId: 'i', codeVerifier: 'v' }).get('grant_type')).toBe('authorization_code');
  });
  it('コールバック検証: state 不一致・error・code 欠落', () => {
    expect(parseCallback('https://app/cb?code=abc&state=s1', 's1')).toBe('abc');
    const code = (u: string, s: string | undefined) => { try { parseCallback(u, s); return 'ok'; } catch (e) { return (e as OAuthCallbackError).code; } };
    expect(code('/cb?code=abc&state=bad', 's1')).toBe('invalid_state');
    expect(code('/cb?code=abc', 's1')).toBe('invalid_state');
    expect(code('/cb?code=abc&state=s1', undefined)).toBe('invalid_state');
    expect(code('/cb?error=access_denied&state=s1', 's1')).toBe('access_denied');
    expect(code('/cb?state=s1', 's1')).toBe('missing_code');
    expect(stateMatches('abc', 'abd')).toBe(false);
  });
});

describe('passwordReset', () => {
  it('トークン: 照合・期限・使用済み・ハッシュのみ保存', async () => {
    const now = 1_000_000;
    const { token, tokenHash, expiresAt } = await issueToken(60_000, now);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenHash).not.toContain(token);
    expect(await checkToken(token, { tokenHash, expiresAt }, now + 1000)).toEqual({ ok: true });
    expect(await checkToken(token, { tokenHash, expiresAt }, expiresAt)).toEqual({ ok: false, reason: 'expired' });
    expect(await checkToken(token, { tokenHash, expiresAt, usedAt: now }, now + 1)).toEqual({ ok: false, reason: 'used' });
    expect(await checkToken(token + 'x', { tokenHash, expiresAt }, now)).toEqual({ ok: false, reason: 'invalid' });
    expect(await checkToken(token, null, now)).toEqual({ ok: false, reason: 'invalid' });
    expect((await issueToken()).token).not.toBe(token);
  });
  it('パスワードポリシー', () => {
    expect(checkPasswordPolicy('short').ok).toBe(false);
    expect(checkPasswordPolicy('a-long-passphrase-2026').ok).toBe(true);
    expect(checkPasswordPolicy('password1').problems.join()).toContain('よく使われる');
    expect(checkPasswordPolicy('aaaaaaaaaaaa').ok).toBe(false);
    expect(checkPasswordPolicy('taro.yamada-2026!', { email: 'taro.yamada@example.com' }).ok).toBe(false);
    expect(checkPasswordPolicy('ＰａｓｓＷｏｒｄ１').problems.join()).toContain('よく使われる'); // 全角でも検出
    expect(checkPasswordPolicy('x'.repeat(129)).ok).toBe(false);
  });
});

describe('webhookSignature', () => {
  const body = '{"id":"evt_1","text":"こんにちは"}';
  const now = 1_700_000_000_000;
  const hex = (key: string, data: string) => createHmac('sha256', key).update(data).digest('hex');
  it('Stripe: 正常・タイムスタンプ許容外・改ざん・複数 v1', async () => {
    const t = now / 1000;
    const v1 = hex('whsec', `${t}.${body}`);
    expect(await verifyStripeSignature(body, `t=${t},v1=${v1}`, 'whsec', 300, now)).toBe(true);
    expect(await verifyStripeSignature(body, `t=${t},v1=bad,v1=${v1}`, 'whsec', 300, now)).toBe(true);
    expect(await verifyStripeSignature(body, `t=${t},v1=${v1}`, 'whsec', 300, now + 301_000)).toBe(false);
    expect(await verifyStripeSignature(body + ' ', `t=${t},v1=${v1}`, 'whsec', 300, now)).toBe(false);
    expect(await verifyStripeSignature(body, `v1=${v1}`, 'whsec', 300, now)).toBe(false);
    expect(await verifyStripeSignature(body, null, 'whsec')).toBe(false);
    expect(await verifyStripeSignature(body, `t=${t},v1=${v1}`, '', 300, now)).toBe(false);
  });
  it('Slack / LINE / 汎用 HMAC', async () => {
    const ts = String(now / 1000);
    const sig = `v0=${hex('sec', `v0:${ts}:${body}`)}`;
    expect(await verifySlackSignature(body, { signature: sig, timestamp: ts }, 'sec', 300, now)).toBe(true);
    expect(await verifySlackSignature(body, { signature: sig, timestamp: ts }, 'sec', 300, now + 400_000)).toBe(false);
    expect(await verifySlackSignature(body, { signature: sig, timestamp: 'abc' }, 'sec', 300, now)).toBe(false);
    const line = createHmac('sha256', 'ch').update(body).digest('base64');
    expect(await verifyLineSignature(body, line, 'ch')).toBe(true);
    expect(await verifyLineSignature(body, line.slice(0, -2) + 'AA', 'ch')).toBe(false);
    expect(await verifyHmacSha256(body, 's', hex('s', body))).toBe(true);
    expect(await verifyHmacSha256(body, 's', hex('s', body).slice(0, -1))).toBe(false);
    expect(await verifyHmacSha256(body, 's', undefined)).toBe(false);
  });
});

describe('idempotency', () => {
  it('同じキーは 1 回だけ実行し、同時実行も統合する', async () => {
    const idem = createIdempotency<number>();
    let n = 0;
    const slow = async () => { await new Promise((r) => setTimeout(r, 20)); return ++n; };
    const [a, b] = await Promise.all([idem.run('k', 'fp', slow), idem.run('k', 'fp', slow)]);
    expect([a, b, n]).toEqual([1, 1, 1]);
    expect(await idem.run('k', 'fp', slow)).toBe(1);
  });
  it('別内容での再利用は 422、失敗は記録されず再試行できる、TTL で期限切れ', async () => {
    let t = 0;
    const idem = createIdempotency<string>({ ttlMs: 100, now: () => t });
    await idem.run('k', 'a', async () => 'x');
    await expect(idem.run('k', 'b', async () => 'y')).rejects.toBeInstanceOf(IdempotencyConflictError);
    await expect(idem.run('f', 'a', async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(await idem.run('f', 'a', async () => 'ok')).toBe('ok');
    t = 101;
    expect(await idem.run('k', 'b', async () => 'new')).toBe('new');
    await expect(idem.run('', 'a', async () => 'x')).rejects.toThrow(RangeError);
  });
  it('maxEntries を超えても件数が増え続けない', async () => {
    const idem = createIdempotency<number>({ maxEntries: 5 });
    for (let i = 0; i < 50; i++) await idem.run(`k${i}`, 'f', async () => i);
    expect(idem.size()).toBeLessThanOrEqual(5);
  });
});
