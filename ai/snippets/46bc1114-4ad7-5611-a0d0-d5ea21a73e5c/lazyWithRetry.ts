import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * lazy() でロードしたチャンクが「Failed to fetch dynamically imported module」で
 * 失敗するのは、新しいデプロイで旧ハッシュのチャンク（例: ChatPage-B5naPtR6.js）が
 * サーバーから消えたあと、古い HTML を開いたままのクライアントが旧チャンクを取りに
 * 行くケースが大半。リロードすれば新しい HTML と新しいチャンクハッシュを取り直して
 * 復旧するので、検出して 1 回だけ自動リロードする。
 *
 * 無限リロード防止:
 * - 横断 Document ガード: sessionStorage + URL `chunkretry=1`（reload をまたいで 1 回）
 * - 同一 Document ガード: メモリ（同一ロード列の連鎖 reload を止める）
 * - 成功時: storage / URL は即クリア（次の F5 で再び 1 回リトライ可能）+ メモリは残す
 */

export const LAZY_RETRY_RELOADED_KEY = 'lazyWithRetry:reloaded';

/** Document 再取得 + storage 不能時の 1 回ガード用クエリパラメータ名 */
export const LAZY_RETRY_QUERY_PARAM = 'chunkretry';

const DYNAMIC_IMPORT_ERROR_PATTERNS: readonly RegExp[] = [
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Loading chunk [\w-]+ failed/i,
  // SPA フォールバック HTML が JS として返ったとき（デプロイ切替）
  /Unexpected token\s*['"]?</i,
  /is not a valid JavaScript MIME type/i,
  /Expected a JavaScript[- ]module script/i,
];

export type LazyRetryOptions = {
  /** sessionStorage 互換のストレージ。未指定なら window.sessionStorage */
  storage?: Storage;
  /**
   * 自動リトライ（Document 再取得）を発火する。
   * 未指定なら `chunkretry=1` を付けて location.replace（付与済みなら reload）。
   * テストでは `reload` を渡してもよい（下位互換）。
   */
  triggerRetry?: () => void;
  /** @deprecated triggerRetry を優先。未指定時のみ triggerRetry の別名として使う */
  reload?: () => void;
  /** URL に chunkretry=1 があるか。未指定なら window.location を読む */
  hasUrlRetryFlag?: () => boolean;
};

/** 同一 Document lifetime。storage/URL クリア後も連鎖 reload を止める */
let memoryRetried = false;

function getMessage(error: unknown): string {
  if (error == null) return '';
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && 'message' in error) {
    const m = (error as { message: unknown }).message;
    return typeof m === 'string' ? m : '';
  }
  return '';
}

export function isDynamicImportError(error: unknown): boolean {
  if (error == null) return false;
  const message = getMessage(error);
  if (!message) return false;
  return DYNAMIC_IMPORT_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

function getDefaultStorage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

function safeGet(storage: Storage | undefined, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(storage: Storage | undefined, key: string, value: string): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemove(storage: Storage | undefined, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // ignore
  }
}

function defaultHasUrlRetryFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URL(window.location.href).searchParams.get(LAZY_RETRY_QUERY_PARAM) === '1';
  } catch {
    return false;
  }
}

function stripChunkRetryQueryFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(LAZY_RETRY_QUERY_PARAM)) return;
    url.searchParams.delete(LAZY_RETRY_QUERY_PARAM);
    const next = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, '', next);
  } catch {
    // ignore
  }
}

function defaultTriggerRetry(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get(LAZY_RETRY_QUERY_PARAM) !== '1') {
      url.searchParams.set(LAZY_RETRY_QUERY_PARAM, '1');
      window.location.replace(url.toString());
      return;
    }
  } catch {
    // fallthrough
  }
  window.location.reload();
}

function hasRetried(
  storage: Storage | undefined,
  hasUrlRetryFlag: () => boolean,
): boolean {
  return (
    memoryRetried ||
    safeGet(storage, LAZY_RETRY_RELOADED_KEY) === '1' ||
    hasUrlRetryFlag()
  );
}

function markRetried(storage: Storage | undefined): void {
  memoryRetried = true;
  safeSet(storage, LAZY_RETRY_RELOADED_KEY, '1');
}

/** storage + URL のみ解除（同一ページの連鎖抑止用に memory は残す） */
function clearCrossDocumentRetryState(
  storage: Storage | undefined,
  stripUrl: boolean,
): void {
  safeRemove(storage, LAZY_RETRY_RELOADED_KEY);
  if (stripUrl) {
    stripChunkRetryQueryFromUrl();
  }
}

/**
 * 自動 / 手動リトライ後のフラグを全解除する。
 * ErrorBoundary の「再読み込み」では先にこれを呼び、ユーザー再試行を許可する。
 */
export function clearLazyChunkRetryState(options: {
  storage?: Storage;
  /** false のとき URL の chunkretry を strip しない（テスト用） */
  stripUrl?: boolean;
} = {}): void {
  memoryRetried = false;
  const storage = options.storage ?? getDefaultStorage();
  clearCrossDocumentRetryState(storage, options.stripUrl !== false);
}

/**
 * factory を実行し、chunk load エラーなら 1 回だけリロードを発火する関数を返す。
 * lazy() に渡しやすいよう「Promise を返す関数」のシグネチャを維持する。
 */
export function createRetryableImport<T>(
  factory: () => Promise<T>,
  options: LazyRetryOptions = {},
): () => Promise<T> {
  const storage = options.storage ?? getDefaultStorage();
  const hasUrlRetryFlag = options.hasUrlRetryFlag ?? defaultHasUrlRetryFlag;
  const triggerRetry = options.triggerRetry ?? options.reload ?? defaultTriggerRetry;
  // テストで storage / hasUrl を差し込んだときは history に触らない
  const stripUrlOnClear = options.storage === undefined && options.hasUrlRetryFlag === undefined;

  return async () => {
    try {
      const value = await factory();
      if (hasRetried(storage, hasUrlRetryFlag)) {
        // F5 では再び 1 回リトライできるよう跨 Document フラグは即消す。
        // 同一ロード列の連鎖は memory で抑止する。
        clearCrossDocumentRetryState(storage, stripUrlOnClear);
        memoryRetried = true;
      }
      return value;
    } catch (error) {
      if (!isDynamicImportError(error)) {
        throw error;
      }
      if (hasRetried(storage, hasUrlRetryFlag)) {
        throw error;
      }
      markRetried(storage);
      triggerRetry();
      return new Promise<T>(() => {
        /* never resolves */
      });
    }
  };
}

/**
 * React.lazy のドロップイン置き換え。chunk load 失敗時に自動でページを 1 回リロードする。
 */
export function lazyWithRetry<T extends ComponentType<unknown>>(
  factory: () => Promise<{ default: T }>,
  options: LazyRetryOptions = {},
): LazyExoticComponent<T> {
  return lazy(createRetryableImport(factory, options));
}

/** @internal テスト用: モジュール state を初期化 */
export function __resetLazyChunkRetryStateForTests(): void {
  memoryRetried = false;
  clearCrossDocumentRetryState(undefined, false);
}
