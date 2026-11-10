import { isPublicHttpsUrl } from './safeUrl';

export function authorizeAgentFetch(raw: string, rules: readonly { origin: string; pathPrefix: string }[]) {
  if (typeof raw !== 'string' || raw.length > 2048 || !isPublicHttpsUrl(raw) ||
      /[\s\\#]|%(?:2e|2f|5c|25)/i.test(raw)) throw new TypeError('Unsafe agent fetch URL');
  const url = new URL(raw);
  const decoded = decodeURIComponent(url.pathname);
  if (/[\u0000-\u001f\u007f]/.test(decoded) || url.search) throw new TypeError('Unsafe agent fetch URL');
  const allowed = rules.some(({ origin, pathPrefix }) => url.origin === origin &&
    /^\/[A-Za-z0-9_/-]*\/$/.test(pathPrefix) && decoded.startsWith(pathPrefix));
  if (!allowed) throw new TypeError('Agent fetch route is not authorized');
  return url.href;
}
