// These protocol endpoints authenticate registrations and token exchanges themselves.
// Consent, MCP tools, and administrative APIs still require authentication.
const PUBLIC_MCP_OAUTH_PATHS = new Set([
  '/.well-known/oauth-protected-resource',
  '/.well-known/oauth-authorization-server/_emdash',
  '/_emdash/api/oauth/register',
  '/_emdash/api/oauth/token',
]);

/**
 * RFC 9728 / RFC 8414 OAuth discovery paths.
 * Claude and other MCP clients discover via:
 * - /.well-known/oauth-protected-resource (root and path-suffixed variants)
 * - /.well-known/oauth-authorization-server (root and path-suffixed variants)
 * - /.well-known/openid-configuration (OpenID Connect discovery)
 */
function isOAuthDiscoveryPath(path: string): boolean {
  // Root discovery (RFC 8414 §3.1)
  if (path === '/.well-known/oauth-authorization-server') return true;
  // OpenID Connect discovery (may be used as fallback)
  if (path === '/.well-known/openid-configuration') return true;
  // Path-suffixed resource metadata (RFC 9728 §3.1)
  if (path.startsWith('/.well-known/oauth-protected-resource')) return true;
  // Path-suffixed AS metadata (RFC 8414 §3.2)
  if (path.startsWith('/.well-known/oauth-authorization-server/')) return true;
  return false;
}

export function adminEmails(value: unknown): Set<string> {
  return new Set(typeof value === 'string' ? value.split(',').map(v => v.trim().toLowerCase()).filter(Boolean) : []);
}
export function isAllowedEmail(email: string | undefined, allowlist: unknown): boolean {
  return !!email && adminEmails(allowlist).has(email.toLowerCase());
}
export function safeReturnPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/';
  try { const url = new URL(value, 'https://local.invalid'); return url.origin === 'https://local.invalid' ? url.pathname + url.search : '/'; } catch { return '/'; }
}
export function isPublicSitePath(path: string): boolean {
  return PUBLIC_MCP_OAUTH_PATHS.has(path) || isOAuthDiscoveryPath(path) || /^\/blog\/?$/.test(path) || path === '/login' || path === '/robots.txt' || path === '/sitemap.xml' ||
    path === '/favicon.ico' || /^\/(?:_astro|images|fonts)\//.test(path) || path === '/_emdash/api/health' ||
    path.startsWith('/_emdash/api/media/file/') || /^\/_emdash\/api\/auth\/oauth\/google(?:\/callback)?\/?$/.test(path) ||
    path === '/_emdash/api/auth/logout';
}
export function isDisabledAuthPath(path: string): boolean {
  return path.startsWith('/_emdash/api/setup') || (path.startsWith('/_emdash/api/auth/') &&
    !/^\/_emdash\/api\/auth\/(?:oauth\/google(?:\/callback)?\/?|logout\/?)$/.test(path));
}
