const AUTH_SIGNOUT_PENDING_KEY = 'auth_signout_pending';

export function markAuthSignoutPending(): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(AUTH_SIGNOUT_PENDING_KEY, '1');
}

export function isAuthSignoutPending(): boolean {
  if (typeof window === 'undefined') return false;
  return sessionStorage.getItem(AUTH_SIGNOUT_PENDING_KEY) === '1';
}

export function clearAuthSignoutPending(): void {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(AUTH_SIGNOUT_PENDING_KEY);
}
