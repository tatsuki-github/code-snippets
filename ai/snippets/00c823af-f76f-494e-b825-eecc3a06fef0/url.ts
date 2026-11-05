/**
 * url — URL 操作ユーティリティ
 *
 * 外部ライブラリ不要の純粋関数集。
 * ブラウザ標準の URL / URLSearchParams API を活用。
 *
 * 収録関数:
 * - buildUrl      : ベース URL + パス + クエリパラメータを組み立てる
 * - parseQuery    : クエリ文字列をオブジェクトに変換
 * - stringifyQuery: オブジェクトをクエリ文字列に変換
 * - updateQuery   : 現在の URL のクエリパラメータを更新
 * - removeQuery   : 指定クエリパラメータを削除
 * - isAbsoluteUrl : 絶対 URL かどうか
 * - getOrigin     : オリジン部分を取得
 * - joinPath      : パスセグメントを結合
 * - extractDomain : ドメイン名を取得
 * - addTrailingSlash / removeTrailingSlash
 */

// ================================================================
// URL 組み立て
// ================================================================

/**
 * ベース URL・パス・クエリパラメータから URL を組み立てる
 *
 * @example
 * buildUrl("https://api.example.com", "/users", { page: 1, limit: 20 });
 * // "https://api.example.com/users?page=1&limit=20"
 *
 * buildUrl("/api/search", "", { q: "hello world", lang: "ja" });
 * // "/api/search?q=hello+world&lang=ja"
 */
export function buildUrl(
  base: string,
  path = "",
  params?: Record<string, string | number | boolean | undefined | null>,
): string {
  const joined = joinPath(base, path);

  if (!params || Object.keys(params).length === 0) return joined;

  const query = stringifyQuery(params);
  return query ? `${joined}?${query}` : joined;
}

/**
 * オブジェクトをクエリ文字列に変換する（null/undefined はスキップ）
 *
 * @example
 * stringifyQuery({ page: 1, q: "hello world" }); // "page=1&q=hello+world"
 */
export function stringifyQuery(
  params: Record<string, string | number | boolean | undefined | null>,
): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      sp.set(key, String(value));
    }
  }
  return sp.toString();
}

/**
 * クエリ文字列をオブジェクトに変換する
 *
 * @example
 * parseQuery("?page=1&q=hello");  // { page: "1", q: "hello" }
 * parseQuery("page=1&q=hello");   // { page: "1", q: "hello" }
 */
export function parseQuery(queryString: string): Record<string, string> {
  const qs = queryString.startsWith("?") ? queryString.slice(1) : queryString;
  const sp = new URLSearchParams(qs);
  return Object.fromEntries(sp.entries());
}

// ================================================================
// クエリパラメータ操作
// ================================================================

/**
 * URL のクエリパラメータを追加・更新した新しい URL を返す
 *
 * @example
 * updateQuery("/search?q=hello", { page: 2 }); // "/search?q=hello&page=2"
 * updateQuery("/search?page=1", { page: 2 });  // "/search?page=2"
 */
export function updateQuery(
  url: string,
  updates: Record<string, string | number | boolean | undefined | null>,
): string {
  const [base, qs = ""] = url.split("?");
  const sp = new URLSearchParams(qs);

  for (const [key, value] of Object.entries(updates)) {
    if (value === undefined || value === null) {
      sp.delete(key);
    } else {
      sp.set(key, String(value));
    }
  }

  const query = sp.toString();
  return query ? `${base}?${query}` : base ?? "";
}

/**
 * URL から指定のクエリパラメータを削除した新しい URL を返す
 *
 * @example
 * removeQuery("/search?q=hello&page=2", "page"); // "/search?q=hello"
 */
export function removeQuery(url: string, ...keys: string[]): string {
  return updateQuery(
    url,
    Object.fromEntries(keys.map(k => [k, null])),
  );
}

// ================================================================
// 判定
// ================================================================

/**
 * 絶対 URL かどうかを判定する
 *
 * @example
 * isAbsoluteUrl("https://example.com"); // true
 * isAbsoluteUrl("/path/to/page");       // false
 * isAbsoluteUrl("//example.com");       // true
 */
export function isAbsoluteUrl(url: string): boolean {
  return /^([a-zA-Z][a-zA-Z\d+\-.]*:)?\/\//.test(url);
}

// ================================================================
// パス操作
// ================================================================

/**
 * パスセグメントを結合する（重複スラッシュを除去）
 *
 * @example
 * joinPath("https://api.example.com/", "/users/", "/profile"); // "https://api.example.com/users/profile"
 * joinPath("/api", "v1", "users");  // "/api/v1/users"
 */
export function joinPath(...segments: string[]): string {
  if (segments.length === 0) return "";

  const first = segments[0] ?? "";
  const rest = segments.slice(1).map(s => s.replace(/^\/+|\/+$/g, "")).filter(Boolean);

  const base = first.endsWith("/") ? first.slice(0, -1) : first;
  return rest.length > 0 ? `${base}/${rest.join("/")}` : base;
}

/**
 * URL からドメイン名を取得する
 *
 * @example
 * extractDomain("https://www.example.com/path"); // "www.example.com"
 */
export function extractDomain(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/**
 * URL からオリジン（scheme + host + port）を取得する
 *
 * @example
 * getOrigin("https://example.com:8080/path"); // "https://example.com:8080"
 */
export function getOrigin(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function addTrailingSlash(url: string): string {
  return url.endsWith("/") ? url : `${url}/`;
}

export function removeTrailingSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

// 使用例:
// buildUrl("https://api.example.com", "/search", { q: "TypeScript", page: 1 });
// // "https://api.example.com/search?q=TypeScript&page=1"
//
// updateQuery(window.location.href, { tab: "settings" });
//
// joinPath("/api", "v2", "users"); // "/api/v2/users"
