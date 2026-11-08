/**
 * URL パターンの照合（ポップアップ・広告・A/B テストの「このページで出す」条件）。パターンは利用者（運営画面の入力）が書くため、正規表現に変換せず
 * パスの区切りごとに比較する（正規表現の暴走＝ReDoS を起こさない）。`*` は 1 区間、`**` は任意の深さ、`:` なしの完全一致、クエリとフラグメントは無視、末尾の `/` は無視。
 * 例: `/products/*` は /products/123 に一致、/products/123/reviews には一致しない。`/blog/**` は /blog 配下すべて。`https://shop.example.com/cart` はホストも比較する。
 */
export type ParsedUrl = { host: string; segments: string[] };
const MAX_PATTERN = 300, MAX_SEGMENTS = 20;

/** URL（絶対 URL、またはパスだけ）を比較用に分解する。解釈できなければ null。パスの大文字小文字は区別し、ホストは区別しない。 */
export function parseUrl(raw: string): ParsedUrl | null {
  if (raw.length > 2000) return null;
  try {
    const u = new URL(raw, 'http://placeholder.invalid');
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const host = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || raw.startsWith('//') ? u.hostname.toLowerCase() : '';
    let path: string;
    try { path = decodeURI(u.pathname); } catch { path = u.pathname; }
    const segments = path.split('/').filter(Boolean);
    return segments.length > 100 ? null : { host, segments };
  } catch {
    return null;
  }
}

export type Matcher = (url: string) => boolean;
/** パターンを照合関数にする。不正なパターン（長すぎる・深すぎる・`**` の連続・`*` を含む中途半端な区間）は例外。 */
export function compilePattern(pattern: string): Matcher {
  if (!pattern || pattern.length > MAX_PATTERN) throw new RangeError('pattern must be 1-300 characters');
  const p = parseUrl(pattern);
  if (!p) throw new RangeError('invalid pattern');
  if (p.segments.length > MAX_SEGMENTS) throw new RangeError('pattern is too deep');
  if (p.host.includes('*')) throw new RangeError('wildcards are not allowed in host');
  for (let i = 0; i < p.segments.length; i++) {
    const s = p.segments[i]!;
    if (s.includes('*') && s !== '*' && s !== '**') throw new RangeError('wildcard must be a whole path segment (* or **)');
    if (s === '**' && p.segments[i + 1] === '**') throw new RangeError('consecutive ** is not allowed');
  }
  const pat = p.segments;
  return (url) => {
    const u = parseUrl(url);
    if (!u || (p.host && u.host !== p.host)) return false;
    // ** を含む照合は動的計画法（パターン長 × URL 長）で行い、最悪でも二乗時間で終わる
    const n = pat.length, m = u.segments.length;
    let prev = new Array<boolean>(m + 1).fill(false);
    prev[0] = true;
    for (let i = 1; i <= n; i++) {
      const cur = new Array<boolean>(m + 1).fill(false);
      const s = pat[i - 1]!;
      cur[0] = s === '**' && prev[0]!;
      for (let j = 1; j <= m; j++) {
        if (s === '**') cur[j] = prev[j]! || cur[j - 1]! || prev[j - 1]!; // 0 区間 / 1 区間以上
        else cur[j] = prev[j - 1]! && (s === '*' || s === u.segments[j - 1]);
      }
      prev = cur;
    }
    return prev[m]!;
  };
}
/** パターンのどれかに一致するか。patterns が空なら「すべてのページ」。 */
export function matchesAny(patterns: readonly string[], url: string): boolean {
  return patterns.length === 0 || patterns.some((p) => compilePattern(p)(url));
}
