import { parseCookies, serializeCookie, signValue, unsignValue } from './cookies';

const secret = 'a-long-random-secret-from-env';
const setCookie = serializeCookie('__Host-session', await signValue('sess_abc123', secret), { maxAgeSec: 60 * 60 * 24 * 7 });
// response.headers.append('Set-Cookie', setCookie)

const cookies = parseCookies('__Host-session=' + setCookie.split(';')[0]!.split('=').slice(1).join('='));
const sessionId = await unsignValue(cookies['__Host-session'] ?? '', secret); // 改ざんされていれば null
console.log(sessionId);
