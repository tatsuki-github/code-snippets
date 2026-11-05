/**
 * CIAM opaque login_hint (ID token optional claim). Must not be email/UPN — those route to MSA federation.
 * Microsoft values are typically `O.` + base64/base64url (may include `=` padding).
 */
export function isOpaqueCiamLoginHint(value: string | undefined | null): boolean {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes('@')) return false;
  if (trimmed.length < 4 || trimmed.length > 4096) return false;
  return /^[A-Za-z0-9._=+\/-]+$/.test(trimmed);
}
