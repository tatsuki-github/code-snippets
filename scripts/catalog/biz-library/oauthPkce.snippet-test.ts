
import { describe, expect, it } from 'vitest';
import { buildAuthorizeUrl, buildTokenRequestBody, createPkcePair, OAuthCallbackError, parseCallback, pkceChallenge, stateMatches } from './oauthPkce';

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
