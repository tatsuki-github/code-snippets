/**
 * brand — ブランド型（名目的型付け）
 *
 * 設計原則（Effective TypeScript 項目35, 36, 64）:
 * - 同じプリミティブ型の値を型レベルで区別する
 * - UserId と PostId の混同をコンパイル時に防ぐ
 * - as const で型アサーションを局所化
 */

// ================================================================
// ブランド型の基盤
// ================================================================

declare const __brand: unique symbol;

/** ブランド型を定義するヘルパー型 */
export type Brand<T, B extends string> = T & { readonly [__brand]: B };

/**
 * ブランド型のファクトリ関数を生成する
 * @example
 * const UserId = createBrand<string, "UserId">();
 * const userId = UserId("abc123"); // UserId 型
 */
export function createBrand<T, B extends string>() {
  return (value: T): Brand<T, B> => value as Brand<T, B>;
}

// ================================================================
// よく使うブランド型の定義
// ================================================================

/** ユーザーID */
export type UserId = Brand<string, "UserId">;
export const UserId = createBrand<string, "UserId">();

/** アイテムID */
export type ItemId = Brand<string, "ItemId">;
export const ItemId = createBrand<string, "ItemId">();

/** 正の整数（件数・インデックスなど） */
export type PositiveInt = Brand<number, "PositiveInt">;
export function toPositiveInt(n: number): PositiveInt {
  if (!Number.isInteger(n) || n <= 0) {
    throw new RangeError(`PositiveInt requires a positive integer, got ${n}`);
  }
  return n as PositiveInt;
}

/** 0以上の整数（ページ番号など） */
export type NonNegativeInt = Brand<number, "NonNegativeInt">;
export function toNonNegativeInt(n: number): NonNegativeInt {
  if (!Number.isInteger(n) || n < 0) {
    throw new RangeError(`NonNegativeInt requires a non-negative integer, got ${n}`);
  }
  return n as NonNegativeInt;
}

/** 0〜1の割合（パーセンテージなど）*/
export type Ratio = Brand<number, "Ratio">;
export function toRatio(n: number): Ratio {
  if (n < 0 || n > 1) {
    throw new RangeError(`Ratio must be between 0 and 1, got ${n}`);
  }
  return n as Ratio;
}

/** メールアドレス文字列 */
export type EmailAddress = Brand<string, "EmailAddress">;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function toEmailAddress(value: string): EmailAddress {
  if (!EMAIL_REGEX.test(value)) {
    throw new TypeError(`Invalid email address: ${value}`);
  }
  return value as EmailAddress;
}

/** URL文字列 */
export type HttpUrl = Brand<string, "HttpUrl">;
export function toHttpUrl(value: string): HttpUrl {
  const url = new URL(value); // URL が不正なら TypeError を throw
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new TypeError(`HttpUrl requires http or https, got ${url.protocol}`);
  }
  return value as HttpUrl;
}

// ================================================================
// 使用例
// ================================================================

/*
// ID の混同をコンパイルエラーで防ぐ
function getUser(id: UserId): Promise<User> { ... }
function getPost(id: PostId): Promise<Post> { ... }

const userId = UserId("u-123");
const postId = PostId("p-456");

getUser(userId); // OK
getUser(postId); // コンパイルエラー！型 'PostId' は 'UserId' に割り当てられない

// バリデーション付き変換
const email = toEmailAddress(input); // 不正なら TypeError を throw
const ratio = toRatio(0.75);         // OK → Ratio 型
const ratio2 = toRatio(1.5);         // RangeError を throw
*/
