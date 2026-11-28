import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWTPayload } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  EntraTokenError,
  authorize,
  bearerToken,
  createEntraTokenVerifier,
  entraExternalIdAuthority,
  entraExternalIdIssuer,
  entraIssuers,
  entraJwksUrl,
  tokenErrorResponse,
  type EntraVerifierConfig,
} from './entraExternalId';
import { createEntraExternalIdProvider, entraExternalIdProviderFromEnv } from './entraExternalIdProvider';

const TID = 'aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb';
const OTHER_TID = 'cccccccc-1111-2222-3333-dddddddddddd';
const API = '99999999-8888-7777-6666-555555555555';
const CLIENT = '12345678-1234-1234-1234-123456789012';
const now = () => Math.floor(Date.now() / 1000);

let sign: (claims: JWTPayload, o?: { kid?: string; alg?: string; exp?: number; nbf?: number }) => Promise<string>;
let keys: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const other = await generateKeyPair('RS256'); // JWKS に載っていない鍵
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  keys = createLocalJWKSet({ keys: [jwk] });
  sign = async (claims, o = {}) => {
    const jwt = new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: o.kid ?? 'k1', typ: 'JWT' }).setIssuedAt(now() - 10);
    jwt.setExpirationTime(o.exp ?? now() + 3600);
    if (o.nbf) jwt.setNotBefore(o.nbf);
    return jwt.sign(o.kid === 'unknown' ? other.privateKey : privateKey);
  };
});

const externalConfig = (): EntraVerifierConfig => ({ kind: 'external-id', tenantId: TID, audience: [API, `api://${API}`], keys });
const userClaims = (over: JWTPayload = {}): JWTPayload => ({
  iss: entraExternalIdIssuer(TID), aud: API, tid: TID, sub: 'sub-1', oid: 'oid-1', azp: CLIENT, scp: 'Orders.Read Profile.Read', name: '利用者', ...over,
});

describe('issuer・authority・JWKS の URL', () => {
  it('External ID はテナント ID のホスト、authority はテナント名のホスト', () => {
    expect(entraExternalIdIssuer(TID)).toBe(`https://${TID}.ciamlogin.com/${TID}/v2.0`);
    expect(entraExternalIdAuthority('Contoso', TID)).toBe(`https://contoso.ciamlogin.com/${TID}/v2.0`);
    expect(entraJwksUrl('external-id', TID).href).toBe(`https://${TID}.ciamlogin.com/${TID}/discovery/v2.0/keys`);
    expect(entraJwksUrl('workforce', TID).href).toBe(`https://login.microsoftonline.com/${TID}/discovery/v2.0/keys`);
  });
  it('Workforce は v2 の issuer、acceptV1Tokens で sts.windows.net も足す', () => {
    expect(entraIssuers({ kind: 'workforce', tenantId: TID })).toEqual([`https://login.microsoftonline.com/${TID}/v2.0`]);
    expect(entraIssuers({ kind: 'workforce', tenantId: TID, acceptV1Tokens: true })).toContain(`https://sts.windows.net/${TID}/`);
  });
  it('テナント ID が GUID でない・テナント名が不正ならエラー', () => {
    expect(() => entraExternalIdIssuer('contoso')).toThrow(/GUID/);
    expect(() => entraExternalIdAuthority('a.b', TID)).toThrow(/サブドメイン/);
    expect(() => createEntraTokenVerifier({ kind: 'external-id', tenantId: TID, audience: [], keys })).toThrow(/audience/);
  });
});

describe('createEntraTokenVerifier（External ID）', () => {
  it('正しいトークンを検証し、クレームを整えて返す', async () => {
    const v = createEntraTokenVerifier(externalConfig());
    const c = await v.verify(await sign(userClaims()), { scopes: ['Orders.Read'] });
    expect(c).toMatchObject({ oid: 'oid-1', tid: TID, clientId: CLIENT, scopes: ['Orders.Read', 'Profile.Read'], roles: [], isAppOnly: false, name: '利用者' });
  });
  it('Application ID URI の aud も受け付ける', async () => {
    const v = createEntraTokenVerifier(externalConfig());
    await expect(v.verify(await sign(userClaims({ aud: `api://${API}` })))).resolves.toMatchObject({ oid: 'oid-1' });
  });
  it.each([
    ['issuer が違う（Workforce の形）', { iss: `https://login.microsoftonline.com/${TID}/v2.0` }, /iss/],
    ['audience が違う（別の API・Graph）', { aud: '00000003-0000-0000-c000-000000000000' }, /aud/],
    ['tid が違う', { tid: OTHER_TID }, /テナント/],
  ])('%s → 401', async (_label, over, msg) => {
    const v = createEntraTokenVerifier(externalConfig());
    const err = await v.verify(await sign(userClaims(over))).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EntraTokenError);
    expect(err).toMatchObject({ status: 401, code: 'invalid_token' });
    expect((err as Error).message).toMatch(msg);
  });
  it('extraIssuers で実際に観測した issuer を足せる', async () => {
    const iss = `https://login.microsoftonline.com/${TID}/v2.0`;
    const v = createEntraTokenVerifier({ ...externalConfig(), extraIssuers: [iss] });
    await expect(v.verify(await sign(userClaims({ iss })))).resolves.toMatchObject({ tid: TID });
  });
  it('JWKS にない鍵（kid）の署名は 401', async () => {
    const v = createEntraTokenVerifier(externalConfig());
    await expect(v.verify(await sign(userClaims(), { kid: 'unknown' }))).rejects.toMatchObject({ status: 401 });
  });
  it('HS256 など RS256 以外は受け付けない', async () => {
    const v = createEntraTokenVerifier(externalConfig());
    const hs = await new SignJWT(userClaims()).setProtectedHeader({ alg: 'HS256', kid: 'k1' }).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode('x'.repeat(32)));
    await expect(v.verify(hs)).rejects.toMatchObject({ status: 401 });
  });
  it('期限切れは許容（既定 120 秒）を超えたら 401、許容内なら通す', async () => {
    const v = createEntraTokenVerifier(externalConfig());
    await expect(v.verify(await sign(userClaims(), { exp: now() - 60 }))).resolves.toMatchObject({ oid: 'oid-1' });
    await expect(v.verify(await sign(userClaims(), { exp: now() - 300 }))).rejects.toMatchObject({ status: 401, message: expect.stringMatching(/有効期限/) });
    const strict = createEntraTokenVerifier({ ...externalConfig(), clockToleranceSec: 0 });
    await expect(strict.verify(await sign(userClaims(), { exp: now() - 60 }))).rejects.toMatchObject({ status: 401 });
  });
  it('nbf が未来すぎるトークンは 401（時計のずれの範囲なら通す）', async () => {
    const v = createEntraTokenVerifier(externalConfig());
    await expect(v.verify(await sign(userClaims(), { nbf: now() + 60 }))).resolves.toBeTruthy();
    await expect(v.verify(await sign(userClaims(), { nbf: now() + 600 }))).rejects.toMatchObject({ status: 401 });
  });
  it('スコープが足りなければ 403 と WWW-Authenticate の insufficient_scope', async () => {
    const v = createEntraTokenVerifier(externalConfig());
    const err = (await v.verify(await sign(userClaims({ scp: 'Profile.Read' })), { scopes: ['Orders.Write'] }).catch((e: unknown) => e)) as EntraTokenError;
    expect(err).toMatchObject({ status: 403, code: 'insufficient_scope' });
    expect(err.wwwAuthenticate).toBe('Bearer error="insufficient_scope", error_description="The access token lacks the required scope or role", scope="Orders.Write"');
  });
  it('許可していないクライアント（azp）は 403', async () => {
    const v = createEntraTokenVerifier({ ...externalConfig(), allowedClientIds: ['other-client'] });
    await expect(v.verify(await sign(userClaims()))).rejects.toMatchObject({ status: 403 });
  });
});

describe('Workforce・アプリ トークン', () => {
  const wf = (): EntraVerifierConfig => ({ kind: 'workforce', tenantId: TID, audience: `api://${API}`, keys, acceptV1Tokens: true });
  it('v1 トークン（sts.windows.net・appid）を acceptV1Tokens で受け付ける', async () => {
    const v = createEntraTokenVerifier(wf());
    const c = await v.verify(await sign({ iss: `https://sts.windows.net/${TID}/`, aud: `api://${API}`, tid: TID, sub: 's', oid: 'o', appid: CLIENT, scp: 'User.Read' }));
    expect(c.clientId).toBe(CLIENT);
  });
  it('アプリ ロールのトークン（scp なし・oid = sub）は roles で認可し、スコープ要求では通さない', async () => {
    const v = createEntraTokenVerifier(wf());
    const token = await sign({ iss: `https://login.microsoftonline.com/${TID}/v2.0`, aud: `api://${API}`, tid: TID, sub: 'sp', oid: 'sp', azp: CLIENT, roles: ['Orders.Read.All'] });
    await expect(v.verify(token, { scopes: ['Orders.Read'], roles: ['Orders.Read.All'] })).resolves.toMatchObject({ isAppOnly: true, roles: ['Orders.Read.All'] });
    await expect(v.verify(token, { scopes: ['Orders.Read'] })).rejects.toMatchObject({ status: 403 });
  });
});

describe('authorize（判定だけ）', () => {
  it('スコープは全部、ロールはどれか。要件なしは通す', () => {
    const user = { scopes: ['a', 'b'], roles: [], isAppOnly: false };
    expect(() => authorize(user, {})).not.toThrow();
    expect(() => authorize(user, { scopes: ['a', 'b'] })).not.toThrow();
    expect(() => authorize(user, { scopes: ['a', 'c'] })).toThrow(EntraTokenError);
    expect(() => authorize({ scopes: [], roles: ['x'], isAppOnly: true }, { roles: ['y', 'x'] })).not.toThrow();
  });
});

describe('bearerToken・tokenErrorResponse', () => {
  it('Authorization: Bearer を取り出し、なければ 401（invalid_request）', () => {
    expect(bearerToken(new Headers({ authorization: 'Bearer aaa.bbb.ccc' }))).toBe('aaa.bbb.ccc');
    expect(() => bearerToken(new Request('https://x', { headers: { authorization: 'Basic abc' } }))).toThrow(EntraTokenError);
    expect(() => bearerToken(new Headers())).toThrow(/Bearer/);
  });
  it('EntraTokenError を JSON と WWW-Authenticate にする。それ以外は投げ直す', async () => {
    const res = tokenErrorResponse(new EntraTokenError(401, 'invalid_token', '期限切れ'));
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toContain('error="invalid_token"');
    expect(await res.json()).toEqual({ error: 'invalid_token', message: '期限切れ' });
    expect(() => tokenErrorResponse(new Error('db down'))).toThrow('db down');
  });
  it('verifyRequest は Request のヘッダーから検証する', async () => {
    const v = createEntraTokenVerifier(externalConfig());
    const req = new Request('https://api.example.com/orders', { headers: { authorization: `Bearer ${await sign(userClaims())}` } });
    await expect(v.verifyRequest(req, { scopes: ['Orders.Read'] })).resolves.toMatchObject({ oid: 'oid-1' });
  });
});

describe('createEntraExternalIdProvider（Auth.js）', () => {
  it('テナント ID のホストの issuer と OIDC だけのスコープで MicrosoftEntraID を作る', async () => {
    const p = createEntraExternalIdProvider({ clientId: 'cid', clientSecret: 'sec', tenantId: TID, extraScopes: [`api://${API}/Orders.Read`] });
    expect(p.id).toBe('microsoft-entra-id'); // 既定値。利用者の設定（options）が Auth.js の初期化時に上書きする
    expect(p.options).toMatchObject({ id: 'entra-external-id', issuer: `https://${TID}.ciamlogin.com/${TID}/v2.0`, clientId: 'cid' });
    expect(p.options?.authorization).toEqual({ params: { scope: `openid profile email offline_access api://${API}/Orders.Read` } });
    const profile = await p.options!.profile!({ sub: 's', oid: 'o', name: 'N', preferred_username: 'n@example.com' } as never, {} as never);
    expect(profile).toEqual({ id: 'o', name: 'N', email: 'n@example.com', image: null });
  });
  it('環境変数が一部だけならエラー、全部ないなら null', () => {
    expect(entraExternalIdProviderFromEnv({})).toBeNull();
    expect(() => entraExternalIdProviderFromEnv({ AUTH_ENTRA_EXTERNAL_ID_ID: 'x' })).toThrow(/そろえて/);
  });
});
