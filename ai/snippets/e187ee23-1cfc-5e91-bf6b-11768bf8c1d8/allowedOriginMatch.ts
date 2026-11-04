/**
 * ALLOWED_ORIGINS のエントリ（完全一致または `*` ワイルドカード）と Origin の照合。
 * CORS（config）と同じルールを CSRF でも使う。
 */

export function normalizeCorsOrigin(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

export function isOriginMatchingAllowedEntry(requestOrigin: string, allowedEntry: string): boolean {
  const origin = normalizeCorsOrigin(requestOrigin);
  const allowed = normalizeCorsOrigin(allowedEntry);
  if (!origin || !allowed) return false;
  if (origin === allowed) return true;
  if (!allowed.includes('*')) return false;

  const escaped = allowed.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const pattern = escaped.replace(/\*/g, '.*');
  return new RegExp(`^${pattern}$`).test(origin);
}

export function isOriginInAllowedList(requestOrigin: string, allowedEntries: Iterable<string>): boolean {
  for (const entry of allowedEntries) {
    if (isOriginMatchingAllowedEntry(requestOrigin, entry)) {
      return true;
    }
  }
  return false;
}
