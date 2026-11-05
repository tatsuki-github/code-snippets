/**
 * string — 文字列操作ユーティリティ
 *
 * 外部ライブラリ不要の純粋関数集。
 *
 * 収録関数:
 * - slugify        : URL スラッグ化（"Hello World!" → "hello-world"）
 * - truncate       : 最大文字数で切り詰め
 * - capitalize     : 先頭文字を大文字に
 * - titleCase      : 各単語の先頭を大文字に
 * - camelToKebab   : camelCase → kebab-case
 * - kebabToCamel   : kebab-case → camelCase
 * - snakeToCamel   : snake_case → camelCase
 * - camelToSnake   : camelCase → snake_case
 * - pluralize      : 単数/複数形切り替え
 * - stripHtml      : HTML タグを除去
 * - countWords     : 単語数カウント
 * - padStart/End   : 文字でパディング
 * - template       : {{変数}} 置換
 * - escapeHtml     : HTML 特殊文字をエスケープ
 * - unescapeHtml   : HTML エンティティを元に戻す
 * - isBlank        : 空白のみかどうか
 * - randomString   : ランダム文字列生成
 */

// ================================================================
// スラッグ・ケース変換
// ================================================================

/**
 * 文字列を URL スラッグに変換する
 *
 * @example
 * slugify("Hello, World!"); // "hello-world"
 * slugify("日本語タイトル");   // "日本語タイトル"（非ASCII はそのまま保持）
 */
export function slugify(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "") // 英数字・Unicode 文字・スペース・ハイフン以外を除去
    .replace(/[\s_]+/g, "-")            // スペース・アンダースコアをハイフンに
    .replace(/-+/g, "-")                // 連続ハイフンを1つに
    .replace(/^-|-$/g, "");             // 先頭・末尾のハイフンを除去
}

/**
 * camelCase → kebab-case
 *
 * @example
 * camelToKebab("helloWorld"); // "hello-world"
 * camelToKebab("XMLParser"); // "xml-parser"
 */
export function camelToKebab(str: string): string {
  return str
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-z\d])([A-Z])/g, "$1-$2")
    .toLowerCase();
}

/**
 * kebab-case → camelCase
 *
 * @example
 * kebabToCamel("hello-world"); // "helloWorld"
 */
export function kebabToCamel(str: string): string {
  return str.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

/**
 * snake_case → camelCase
 *
 * @example
 * snakeToCamel("hello_world"); // "helloWorld"
 */
export function snakeToCamel(str: string): string {
  return str.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

/**
 * camelCase → snake_case
 *
 * @example
 * camelToSnake("helloWorld"); // "hello_world"
 */
export function camelToSnake(str: string): string {
  return str
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .replace(/([a-z\d])([A-Z])/g, "$1_$2")
    .toLowerCase();
}

// ================================================================
// 大文字・小文字
// ================================================================

/**
 * 先頭文字を大文字にする
 *
 * @example
 * capitalize("hello world"); // "Hello world"
 */
export function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * 各単語の先頭を大文字にする
 *
 * @example
 * titleCase("hello world"); // "Hello World"
 */
export function titleCase(str: string): string {
  return str.replace(/\b\w/g, c => c.toUpperCase());
}

// ================================================================
// トリム・切り詰め
// ================================================================

/**
 * 文字列を最大文字数で切り詰め、末尾に省略記号を付加する
 *
 * @example
 * truncate("Hello, World!", 8);         // "Hello..."
 * truncate("Hello, World!", 8, " …");  // "Hello …"
 */
export function truncate(str: string, maxLength: number, ellipsis = "..."): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - ellipsis.length) + ellipsis;
}

/**
 * 文字列が空白のみかどうか
 *
 * @example
 * isBlank("");       // true
 * isBlank("   ");    // true
 * isBlank("hello");  // false
 */
export function isBlank(str: string): boolean {
  return str.trim().length === 0;
}

// ================================================================
// 複数形
// ================================================================

/**
 * カウントに応じて単数形/複数形を返す（英語向け）
 *
 * @example
 * pluralize(1, "item");           // "1 item"
 * pluralize(3, "item");           // "3 items"
 * pluralize(0, "child", "children"); // "0 children"
 */
export function pluralize(count: number, singular: string, plural?: string): string {
  const p = plural ?? `${singular}s`;
  return `${count} ${count === 1 ? singular : p}`;
}

// ================================================================
// HTML 操作
// ================================================================

/**
 * HTML タグを除去してプレーンテキストを返す
 *
 * @example
 * stripHtml("<p>Hello <strong>World</strong></p>"); // "Hello World"
 */
export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}

/**
 * HTML 特殊文字をエスケープする
 *
 * @example
 * escapeHtml('<script>alert("xss")</script>');
 * // "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"
 */
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * HTML エンティティを元に戻す
 *
 * @example
 * unescapeHtml("&lt;p&gt;Hello&lt;/p&gt;"); // "<p>Hello</p>"
 */
export function unescapeHtml(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'");
}

// ================================================================
// カウント・生成
// ================================================================

/**
 * 単語数をカウントする
 *
 * @example
 * countWords("Hello World foo"); // 3
 */
export function countWords(str: string): number {
  return str.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * {{key}} プレースホルダーを値で置換する
 *
 * @example
 * template("こんにちは、{{name}}さん！", { name: "太郎" }); // "こんにちは、太郎さん！"
 */
export function template(str: string, vars: Record<string, string | number>): string {
  return str.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{{${key}}}`,
  );
}

/**
 * 指定長のランダム文字列を生成する
 *
 * @example
 * randomString(8);           // "a3Kx9mQz"
 * randomString(6, "0123456789"); // "483920"
 */
export function randomString(
  length: number,
  chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
): string {
  return Array.from({ length }, () =>
    chars.charAt(Math.floor(Math.random() * chars.length)),
  ).join("");
}

// 使用例:
// slugify("Next.js チュートリアル #1");  // "nextjs-チュートリアル-1"
// camelToKebab("backgroundColor");       // "background-color"
// truncate("長いテキストです", 6);        // "長いテ..."
// escapeHtml('<img src="x" onerror="alert(1)">'); // エスケープ済み文字列
