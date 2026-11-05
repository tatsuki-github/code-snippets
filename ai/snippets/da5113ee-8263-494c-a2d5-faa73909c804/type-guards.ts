/**
 * type-guards — 再利用可能なカスタム型ガード
 *
 * 設計原則（Effective TypeScript 項目22, 46）:
 * - unknown を受け取り、安全に型を絞り込む
 * - `is` キーワードで型ガード関数を定義
 * - any を使わず unknown で外部入力を処理
 */

// ================================================================
// プリミティブ型ガード
// ================================================================

export function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function isNumber(value: unknown): value is number {
  return typeof value === "number" && !Number.isNaN(value) && Number.isFinite(value);
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

export function isNull(value: unknown): value is null {
  return value === null;
}

export function isUndefined(value: unknown): value is undefined {
  return value === undefined;
}

export function isNullOrUndefined(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}

export function isDefined<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

// ================================================================
// オブジェクト型ガード
// ================================================================

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

export function isArrayOf<T>(
  value: unknown,
  guard: (item: unknown) => item is T
): value is T[] {
  return Array.isArray(value) && value.every(guard);
}

// ================================================================
// 構造型ガード（プロパティ存在確認）
// ================================================================

/**
 * オブジェクトが指定したキーを持つか確認
 * @example
 * if (hasKey(obj, "name")) { obj.name; // string として使用可 }
 */
export function hasKey<K extends PropertyKey>(
  obj: unknown,
  key: K
): obj is Record<K, unknown> {
  return isObject(obj) && key in obj;
}

export function hasStringProp<K extends string>(
  obj: unknown,
  key: K
): obj is Record<K, string> {
  return hasKey(obj, key) && typeof obj[key] === "string";
}

export function hasNumberProp<K extends string>(
  obj: unknown,
  key: K
): obj is Record<K, number> {
  return hasKey(obj, key) && isNumber(obj[key]);
}

// ================================================================
// Error 型ガード
// ================================================================

export function isError(value: unknown): value is Error {
  return value instanceof Error;
}

export function toErrorMessage(value: unknown): string {
  if (isError(value)) return value.message;
  if (isString(value)) return value;
  return "不明なエラーが発生しました";
}

// ================================================================
// 列挙値型ガード（ユニオン型の検証）
// ================================================================

/**
 * 値が指定した配列（リテラルユニオン）のいずれかか確認
 * @example
 * const ROLES = ["admin", "user", "guest"] as const;
 * type Role = typeof ROLES[number];
 * if (isOneOf(value, ROLES)) { // value: Role }
 */
export function isOneOf<T extends readonly unknown[]>(
  value: unknown,
  options: T
): value is T[number] {
  return options.includes(value);
}

// ================================================================
// 使用例
// ================================================================

/*
// API レスポンスの安全な処理
function parseUserResponse(raw: unknown): { id: string; name: string } {
  if (
    hasStringProp(raw, "id") &&
    hasStringProp(raw, "name")
  ) {
    return { id: raw.id, name: raw.name };
  }
  throw new Error("Invalid user response");
}

// エラーハンドリング
try {
  await riskyOperation();
} catch (e) {
  console.error(toErrorMessage(e));
}

// 列挙値の検証
const STATUSES = ["active", "inactive", "pending"] as const;
type Status = typeof STATUSES[number];

function parseStatus(value: unknown): Status {
  if (!isOneOf(value, STATUSES)) {
    throw new Error(`Invalid status: ${value}`);
  }
  return value;
}
*/
