/** Prepended to auth cookie names when set (e.g. `dev.` → `dev.sid_agentstudio`). */
export function getAuthCookiePrefix(): string {
  return (process.env.AUTH_COOKIE_PREFIX ?? '').trim();
}

export function withAuthCookiePrefix(cookieName: string): string {
  const prefix = getAuthCookiePrefix();
  return prefix ? `${prefix}${cookieName}` : cookieName;
}

export function getAgentStudioSessionCookieName(): string {
  const override = process.env.AUTH_SESSION_COOKIE?.trim();
  const base = override || 'sid_agentstudio';
  return withAuthCookiePrefix(base);
}
