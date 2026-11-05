/** 認証・IdP リダイレクト先として正常とみなすホスト */
export const KNOWN_AUTH_HOSTS = [
  'login.microsoftonline.com',
  'login.microsoft.com',
  'login.live.com',
  'b2clogin.com',
  'accounts.google.com',
];

/** 認証フローとみなすパスパターン */
export const KNOWN_AUTH_PATH_PATTERN = /\/(signin|sign-in|log-?in|oauth2?|authorize|session\/continue)/i;

/** オープンリダイレクト検査用の外部 URL（RFC 2606 予約ドメイン） */
export const OPEN_REDIRECT_TEST_URL = 'https://example.com';
export const OPEN_REDIRECT_TEST_HOST = 'example.com';

const TRACKING_COOKIE_PATTERNS = [
  /^cto_/i,
  /^_ga/i,
  /^_gid/i,
  /^_fbp/i,
  /^_gcl_/i,
  /^__utm/i,
  /^hubspot/i,
  /^_hj/i,
  /^_uet/i,
];

const IDP_COOKIE_PATTERNS = [
  /^ESTSAUTH/i,
  /^AADSSO/i,
  /^fpc$/i,
  /^buid$/i,
  /^esctx/i,
  /^SignInStateCookie/i,
  /^x-ms-/i,
  /^stsservicecookie/i,
  /^CCState/i,
  /^brcap/i,
];

/** MSAL 等、仕様上 HttpOnly 等を要求できない Cookie */
export const COOKIE_SECURITY_KNOWN_EXCEPTIONS: Record<
  string,
  { reason: string; skipHttpOnly?: boolean; skipSecure?: boolean; skipSameSite?: boolean }
> = {
  'msal.cache.encryption': {
    reason: 'MSAL.js 仕様上 HttpOnly を設定できない',
    skipHttpOnly: true,
  },
};

export function isTrackingCookieName(name: string): boolean {
  return TRACKING_COOKIE_PATTERNS.some((re) => re.test(name));
}

export function isIdpCookieName(name: string): boolean {
  return IDP_COOKIE_PATTERNS.some((re) => re.test(name));
}

export function isKnownCookieSecurityException(name: string): boolean {
  return name in COOKIE_SECURITY_KNOWN_EXCEPTIONS;
}

export function getCookieSecurityException(name: string) {
  return COOKIE_SECURITY_KNOWN_EXCEPTIONS[name];
}

/** ブラウザセッション Cookie（Expires/Max-Age なしが設計上正常） */
export function isBrowserSessionCookie(expires?: number): boolean {
  return expires === undefined || expires <= 0;
}

export function isKnownAuthRedirectUrl(urlString: string): boolean {
  try {
    const u = new URL(urlString);
    const host = u.hostname.toLowerCase();
    if (KNOWN_AUTH_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
      return true;
    }
    if (KNOWN_AUTH_PATH_PATTERN.test(u.pathname)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * オープンリダイレクト脆弱性の疑いがあるか。
 * テスト用外部 URL（example.com）へ飛んだ場合のみ true。IdP への正常遷移は false。
 */
export function isLikelyOpenRedirectVulnerability(
  originalUrl: string,
  finalUrl: string,
  testExternalHost = OPEN_REDIRECT_TEST_HOST
): boolean {
  try {
    const original = new URL(originalUrl);
    const final = new URL(finalUrl);
    const testHost = testExternalHost.toLowerCase();

    if (final.hostname.toLowerCase().includes(testHost)) {
      return true;
    }

    if (final.origin === original.origin) {
      return false;
    }

    if (isKnownAuthRedirectUrl(finalUrl)) {
      return false;
    }

    return final.hostname.toLowerCase() !== original.hostname.toLowerCase();
  } catch {
    return false;
  }
}

export function isLoginRedirectUrl(urlString: string): boolean {
  if (isKnownAuthRedirectUrl(urlString)) {
    return true;
  }
  const lower = urlString.toLowerCase();
  return (
    lower.includes('/login') ||
    lower.includes('/signin') ||
    lower.includes('b2clogin') ||
    lower.includes('/oauth2/') ||
    lower.includes('/authorize') ||
    lower.includes('login.microsoftonline.com') ||
    lower.includes('session/continue')
  );
}

/**
 * 巡回時にサインイン前から開けていた公開入口か（URL 文字列の完全一致）
 */
export function isPublicEntryUrl(
  urlString: string,
  publicEntryUrls?: string[]
): boolean {
  if (!publicEntryUrls || publicEntryUrls.length === 0) {
    return false;
  }
  return publicEntryUrls.includes(urlString);
}
