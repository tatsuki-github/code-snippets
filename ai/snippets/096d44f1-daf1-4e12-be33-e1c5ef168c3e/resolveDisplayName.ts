export function looksLikeEmailOrUpn(value: string): boolean {
  if (value.includes('@')) return true;
  if (/^d-/.test(value) && !value.includes(' ')) return true;
  return false;
}

/** Entra/MSAL placeholder when Graph has no displayName. */
export function isPlaceholderDisplayName(value: string | undefined | null): boolean {
  const trimmed = value?.trim();
  if (!trimmed) return true;
  if (looksLikeEmailOrUpn(trimmed)) return true;
  return /^unknown$/i.test(trimmed);
}

export function displayNameFromEmailLocalPart(email: string | undefined | null): string | undefined {
  if (!email || typeof email !== 'string') return undefined;
  const localPart = email.split('@')[0]?.trim();
  return localPart || undefined;
}

/** Prefer a real profile name; otherwise use the mailbox local-part before `@`. */
export function resolveDisplayName(
  name: string | undefined | null,
  email: string | undefined | null,
  fallback = 'User',
): string {
  const trimmedName = name?.trim();
  if (trimmedName && !isPlaceholderDisplayName(trimmedName)) {
    return trimmedName;
  }
  return displayNameFromEmailLocalPart(email) || fallback;
}
