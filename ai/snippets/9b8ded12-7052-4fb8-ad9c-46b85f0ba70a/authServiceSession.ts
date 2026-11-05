import type { Request } from 'express';

export const CHAT_APP_KEY = 'chat';
export const CHAT_SESSION_COOKIE = 'sid_chat';

/** @deprecated Use CHAT_APP_KEY */
export const ADMIN_APP_KEY = CHAT_APP_KEY;
/** @deprecated Use CHAT_SESSION_COOKIE */
export const ADMIN_SESSION_COOKIE = CHAT_SESSION_COOKIE;

export type AuthServiceUser = {
  id?: string;
  name?: string;
  email?: string;
  authType?: 'saml' | 'email' | 'msal';
};

/** Prepended to cookie names when set (e.g. `dev.` → `dev.sid_chat`). Must match narekomu-ai-auth. */
export function getAuthCookiePrefix(): string {
  return (process.env.AUTH_COOKIE_PREFIX ?? '').trim();
}

export function withAuthCookiePrefix(cookieName: string): string {
  const prefix = getAuthCookiePrefix();
  return prefix ? `${prefix}${cookieName}` : cookieName;
}

/** Cookie names to probe: prefixed name first, then unprefixed fallback. */
export function getChatSessionCookieNames(): string[] {
  const prefixed = withAuthCookiePrefix(CHAT_SESSION_COOKIE);
  if (prefixed === CHAT_SESSION_COOKIE) {
    return [CHAT_SESSION_COOKIE];
  }
  return [prefixed, CHAT_SESSION_COOKIE];
}

export type ChatSessionCookieRead = {
  sid: string;
  cookieName: string;
};

function isChatSessionCookieName(name: string): boolean {
  return name === CHAT_SESSION_COOKIE || name.endsWith(`.${CHAT_SESSION_COOKIE}`);
}

export function readChatSessionCookie(req: Request): ChatSessionCookieRead | undefined {
  const cookies = req.cookies;
  if (!cookies) return undefined;
  for (const name of getChatSessionCookieNames()) {
    const value = cookies[name];
    if (typeof value === 'string' && value.length > 0) {
      return { sid: value, cookieName: name };
    }
  }
  // auth の AUTH_COOKIE_PREFIX と chatbot 側がずれていても sid_chat 系は拾う
  for (const name of Object.keys(cookies)) {
    if (!isChatSessionCookieName(name)) continue;
    const value = cookies[name];
    if (typeof value === 'string' && value.length > 0) {
      return { sid: value, cookieName: name };
    }
  }
  return undefined;
}

export function hasChatSessionCookie(req: Request): boolean {
  return Boolean(readChatSessionCookie(req));
}

function getAuthServiceBaseUrl(): string | null {
  const base = process.env.AUTH_SERVICE_URL?.trim();
  return base ? base.replace(/\/+$/, '') : null;
}

export function buildChatSessionCookieHeader(req: Request): string | undefined {
  const read = readChatSessionCookie(req);
  if (!read) return undefined;
  return `${read.cookieName}=${read.sid}`;
}

/**
 * When local sessionStore misses (separate process / no Redis), resolve the user via central auth.
 */
export async function resolveUserViaAuthService(req: Request): Promise<AuthServiceUser | null> {
  const base = getAuthServiceBaseUrl();
  const cookieHeader = buildChatSessionCookieHeader(req);
  if (!base || !cookieHeader) return null;

  const url = `${base}/api/auth/me?app=${CHAT_APP_KEY}`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Cookie: cookieHeader },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { authenticated?: boolean; user?: AuthServiceUser };
    if (!data.authenticated || !data.user) return null;
    const { id, email } = data.user;
    if (!id && !email) return null;
    return data.user;
  } catch (error) {
    console.warn('[authServiceSession] auth service /me failed:', error);
    return null;
  }
}
