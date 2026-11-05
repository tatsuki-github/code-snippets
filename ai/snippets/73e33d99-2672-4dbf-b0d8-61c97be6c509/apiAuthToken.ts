export type RopcSessionSnapshot = {
  token: string | null;
  expires: string | null;
  account: string | null;
};

export function readRopcSessionFromStorage(
  getItem: (key: string) => string | null,
): RopcSessionSnapshot {
  return {
    token: getItem('msal_ropc_token'),
    expires: getItem('msal_ropc_expires'),
    account: getItem('msal_ropc_account'),
  };
}

export function resolveValidRopcToken(
  snapshot: RopcSessionSnapshot,
  nowMs: number,
): string | null {
  const { token, expires } = snapshot;
  if (!token || !expires) {
    return null;
  }
  const expiresMs = parseInt(expires, 10);
  if (Number.isNaN(expiresMs) || nowMs >= expiresMs) {
    return null;
  }
  return token;
}

export function pickAccountForSilentToken<T extends { username?: string }>(
  accounts: readonly T[],
  activeAccount: T | null,
): T | null {
  if (accounts.length === 0) {
    return null;
  }
  return activeAccount ?? accounts[0] ?? null;
}

export function hasApiScopesConfigured(scopes: readonly string[] | undefined): boolean {
  return Array.isArray(scopes) && scopes.length > 0;
}
