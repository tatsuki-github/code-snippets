import { bytesFromBase64 } from './protocolBytes';

function fromUrl(value: unknown) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) throw new SyntaxError('Invalid JWK base64url');
  return bytesFromBase64(value.replace(/-/g, '+').replace(/_/g, '/'), 8192);
}

export async function thumbprintPublicJwk(key: Record<string, unknown>) {
  let normalized: Record<string, unknown>;
  if (key.kty === 'RSA') {
    const exponent = fromUrl(key.e), modulus = fromUrl(key.n);
    if (exponent[0] === 0 || modulus[0] === 0) throw new SyntaxError('Nonminimal RSA JWK integer');
    normalized = { e: key.e, kty: 'RSA', n: key.n };
  } else if (key.kty === 'EC') {
    const width = new Map([['P-256', 32], ['P-384', 48], ['P-521', 66]]).get(String(key.crv));
    if (!width || fromUrl(key.x).length !== width || fromUrl(key.y).length !== width) throw new SyntaxError('Invalid EC JWK coordinates');
    normalized = { crv: key.crv, kty: 'EC', x: key.x, y: key.y };
  } else throw new SyntaxError('Unsupported JWK key type');
  const input = new TextEncoder().encode(JSON.stringify(normalized));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
  return btoa(String.fromCharCode(...digest)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
