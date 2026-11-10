type Claims = { iss: string; aud: string | string[]; sub: string; exp: number; nbf?: number; scope?: string };
type Policy = { issuer: string; resource: string; scopes: string[] };

export function authorizeMcpToolClaims(claims: Claims, policy: Policy, nowSec: number) {
  const token = /^[\x21\x23-\x5b\x5d-\x7e]+$/;
  if (!policy.issuer || !policy.resource || !policy.scopes.length ||
      !policy.scopes.every((scope) => token.test(scope)) || !Number.isSafeInteger(nowSec) || nowSec < 0) throw new TypeError('Invalid MCP authorization policy');
  const audience = typeof claims.aud === 'string' ? [claims.aud] : claims.aud;
  if (claims.iss !== policy.issuer || !Array.isArray(audience) || audience.length !== 1 || audience[0] !== policy.resource ||
      typeof claims.sub !== 'string' || !claims.sub || !Number.isSafeInteger(claims.exp) || claims.exp <= nowSec ||
      (claims.nbf !== undefined && (!Number.isSafeInteger(claims.nbf) || claims.nbf > nowSec))) return { kind: 'denied' } as const;
  const granted = typeof claims.scope === 'string' && claims.scope ? claims.scope.split(' ') : [];
  if (granted.some((scope) => !token.test(scope)) || !policy.scopes.every((scope) => granted.includes(scope))) {
    return { kind: 'insufficient-scope' } as const;
  }
  return { kind: 'authorized', subject: claims.sub } as const;
}
