/**
 * ALLOWED_ORIGINS のエントリ（完全一致または `*` ワイルドカード）と Origin の照合。
 * CORS と CSRF で同じルールを使う想定。
 *
 * - Origin は `scheme://host[:port]` の形のみ受け付ける。パス・クエリ・フラグメント・ユーザー情報を含む値は
 *   ワイルドカードに一致させない（例: `https://evil.com/.example.com` を `https://*.example.com` に通さない）。
 * - `*` は 0 文字以上の任意の文字列に一致する（例: `https://*.example.com`, `http://localhost:*`）。
 * - 照合は正規表現を使わない線形時間のグロブ照合。ワイルドカードを多用しても ReDoS にならない。
 */

const ORIGIN_SHAPE = /^[a-z][a-z0-9+.-]*:\/\/[^/?#@\s]+$/i;

export function normalizeCorsOrigin(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

/** `*` だけをワイルドカードとして扱う単純なグロブ照合（O(パターン長 × 文字列長)）。 */
function globMatch(pattern: string, text: string): boolean {
  let p = 0;
  let t = 0;
  let star = -1;
  let mark = 0;
  while (t < text.length) {
    if (p < pattern.length && pattern[p] !== '*' && pattern[p] === text[t]) {
      p++;
      t++;
    } else if (p < pattern.length && pattern[p] === '*') {
      star = p++;
      mark = t;
    } else if (star !== -1) {
      p = star + 1;
      t = ++mark;
    } else {
      return false;
    }
  }
  while (p < pattern.length && pattern[p] === '*') p++;
  return p === pattern.length;
}

export function isOriginMatchingAllowedEntry(requestOrigin: string, allowedEntry: string): boolean {
  const origin = normalizeCorsOrigin(requestOrigin).toLowerCase();
  const allowed = normalizeCorsOrigin(allowedEntry).toLowerCase();
  if (!origin || !allowed) return false;
  if (origin === allowed) return true;
  if (!allowed.includes('*')) return false;
  if (!ORIGIN_SHAPE.test(origin)) return false;
  return globMatch(allowed, origin);
}

export function isOriginInAllowedList(requestOrigin: string, allowedEntries: Iterable<string>): boolean {
  for (const entry of allowedEntries) {
    if (isOriginMatchingAllowedEntry(requestOrigin, entry)) {
      return true;
    }
  }
  return false;
}
