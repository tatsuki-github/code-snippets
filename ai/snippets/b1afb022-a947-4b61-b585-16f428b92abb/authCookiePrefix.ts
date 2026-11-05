/** Prepended to auth cookie names when set (e.g. `dev.` → `dev.sid_admin`). */
export function getAuthCookiePrefix(): string {
  return (process.env.AUTH_COOKIE_PREFIX ?? '').trim();
}

export function withAuthCookiePrefix(cookieName: string): string {
  const prefix = getAuthCookiePrefix();
  return prefix ? `${prefix}${cookieName}` : cookieName;
}

export function getAdminSessionCookieName(): string {
  const base = process.env.AUTH_SESSION_COOKIE?.trim() || 'sid_admin';
  return withAuthCookiePrefix(base);
}
