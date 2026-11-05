/**
 * storage — TTL 付き localStorage ラッパー
 *
 * 標準の localStorage の課題を解決:
 * - 値の期限切れ（TTL: Time To Live）管理
 * - JSON の自動シリアライズ / デシリアライズ
 * - SSR 対応（サーバーサイドで window 未定義の場合に安全）
 * - 型安全なアクセス（ジェネリクス）
 * - sessionStorage との切り替え
 * - エラー時のフォールバック（容量超過 QuotaExceededError など）
 *
 * 用途:
 * - ログイン状態・テーマ設定のキャッシュ
 * - API レスポンスの短期間キャッシュ（TTL 付き）
 * - フォームの下書き保存
 * - ユーザー設定の永続化
 */

// ================================================================
// 型定義
// ================================================================

interface StorageEntry<T> {
  value: T;
  /** 有効期限（Unix ミリ秒）。未設定なら無期限 */
  expiresAt?: number;
}

export interface StorageOptions {
  /** 有効期限（ミリ秒）。例: 60 * 60 * 1000 = 1時間 */
  ttl?: number;
  /** localStorage か sessionStorage か（デフォルト: localStorage） */
  storage?: "local" | "session";
}

// ================================================================
// 内部ユーティリティ
// ================================================================

function getStorage(type: "local" | "session" = "local"): Storage | null {
  if (typeof window === "undefined") return null; // SSR
  return type === "local" ? window.localStorage : window.sessionStorage;
}

// ================================================================
// コア API
// ================================================================

/**
 * 値を保存する（TTL を設定すると有効期限付きで保存）
 *
 * @example
 * storageSet("theme", "dark");
 * storageSet("user_cache", userData, { ttl: 5 * 60 * 1000 }); // 5分間キャッシュ
 */
export function storageSet<T>(
  key: string,
  value: T,
  options: StorageOptions = {},
): boolean {
  const store = getStorage(options.storage);
  if (!store) return false;

  try {
    const entry: StorageEntry<T> = {
      value,
      ...(options.ttl !== undefined
        ? { expiresAt: Date.now() + options.ttl }
        : {}),
    };
    store.setItem(key, JSON.stringify(entry));
    return true;
  } catch (e) {
    console.warn("[storage] 保存に失敗しました:", key, e);
    return false;
  }
}

/**
 * 値を取得する（期限切れなら自動削除して undefined を返す）
 *
 * @example
 * const theme = storageGet<string>("theme");
 * const user  = storageGet<User>("user_cache"); // null なら期限切れ or 未設定
 */
export function storageGet<T>(
  key: string,
  options: Pick<StorageOptions, "storage"> = {},
): T | null {
  const store = getStorage(options.storage);
  if (!store) return null;

  try {
    const raw = store.getItem(key);
    if (raw === null) return null;

    const entry = JSON.parse(raw) as StorageEntry<T>;

    // TTL 期限切れチェック
    if (entry.expiresAt !== undefined && Date.now() > entry.expiresAt) {
      store.removeItem(key);
      return null;
    }

    return entry.value;
  } catch {
    return null;
  }
}

/**
 * 値を削除する
 *
 * @example
 * storageRemove("user_cache");
 */
export function storageRemove(
  key: string,
  options: Pick<StorageOptions, "storage"> = {},
): void {
  getStorage(options.storage)?.removeItem(key);
}

/**
 * 残り有効時間をミリ秒で返す（無期限なら Infinity、期限切れなら 0）
 *
 * @example
 * const remaining = storageTtlMs("user_cache"); // 残り何ms か
 */
export function storageTtlMs(
  key: string,
  options: Pick<StorageOptions, "storage"> = {},
): number {
  const store = getStorage(options.storage);
  if (!store) return 0;

  try {
    const raw = store.getItem(key);
    if (raw === null) return 0;
    const entry = JSON.parse(raw) as StorageEntry<unknown>;
    if (entry.expiresAt === undefined) return Infinity;
    return Math.max(0, entry.expiresAt - Date.now());
  } catch {
    return 0;
  }
}

/**
 * キーが存在し、かつ有効期限内かを確認する
 */
export function storageHas(
  key: string,
  options: Pick<StorageOptions, "storage"> = {},
): boolean {
  return storageGet(key, options) !== null;
}

// ================================================================
// クラス API（名前空間付きで複数キーを管理）
// ================================================================

/**
 * 名前空間付きのストレージマネージャー
 *
 * @example
 * const cache = new StorageNamespace("myapp");
 * cache.set("theme", "dark");
 * cache.set("user", userData, { ttl: 60_000 });
 * cache.get<User>("user");
 * cache.remove("user");
 * cache.clear(); // "myapp:" で始まる全キーを削除
 */
export class StorageNamespace {
  private readonly prefix: string;
  private readonly storageType: "local" | "session";

  constructor(namespace: string, type: "local" | "session" = "local") {
    this.prefix = `${namespace}:`;
    this.storageType = type;
  }

  private key(name: string): string {
    return `${this.prefix}${name}`;
  }

  set<T>(name: string, value: T, options: Omit<StorageOptions, "storage"> = {}): boolean {
    return storageSet(this.key(name), value, { ...options, storage: this.storageType });
  }

  get<T>(name: string): T | null {
    return storageGet<T>(this.key(name), { storage: this.storageType });
  }

  remove(name: string): void {
    storageRemove(this.key(name), { storage: this.storageType });
  }

  has(name: string): boolean {
    return storageHas(this.key(name), { storage: this.storageType });
  }

  ttl(name: string): number {
    return storageTtlMs(this.key(name), { storage: this.storageType });
  }

  /** 名前空間内の全キーを削除する */
  clear(): void {
    const store = getStorage(this.storageType);
    if (!store) return;
    const keysToRemove: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(this.prefix)) keysToRemove.push(k);
    }
    keysToRemove.forEach(k => store.removeItem(k));
  }
}

// 使用例:
// storageSet("theme", "dark");
// const theme = storageGet<string>("theme"); // "dark"
//
// // TTL 付き（5分でキャッシュ失効）
// storageSet("api_result", data, { ttl: 5 * 60 * 1000 });
// const cached = storageGet<ApiResult>("api_result"); // 5分後は null
//
// // 名前空間で管理
// const appStore = new StorageNamespace("myapp");
// appStore.set("user", user, { ttl: 30 * 60 * 1000 }); // 30分
// const user = appStore.get<User>("user");
