import { JwtError, signJwt, verifyJwt } from './jwt';

const secret = process.env.JWT_SECRET ?? 'change-me-to-a-random-string-of-32-bytes-or-more';
const token = await signJwt({ sub: 'user_123', role: 'admin', iss: 'my-app', aud: 'my-api' }, secret, { expiresInSec: 15 * 60 });
try {
  const claims = await verifyJwt(token, secret, { issuer: 'my-app', audience: 'my-api', requireExp: true });
  console.log(claims.sub);
} catch (e) {
  if (e instanceof JwtError) console.log(e.code); // expired / bad_signature など。401 を返す
}
