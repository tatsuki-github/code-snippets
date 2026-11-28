/**
 * Azure Key Vault のシークレットを公式 SDK（@azure/keyvault-secrets）+ マネージド ID で読む。
 * - TTL つきのメモリキャッシュ（Key Vault には 1 コンテナーあたりの要求数の制限があり、要求のたびに読むと 429 になる）。
 * - 同じ名前の同時取得は 1 回の要求にまとめる（起動直後に多数のリクエストが同じシークレットを読むとき）。
 * - 見つからない（404）・無効化（403 + disabled）・期限切れ / まだ有効でない を区別したエラーにする。
 * - 値はログ・例外メッセージに出さない。
 * 必要なロール: Key Vault Secrets User（RBAC モードの Vault）。アクセス ポリシー モードなら get 権限。
 * App Service / Functions のアプリ設定なら、コードで読まず「Key Vault 参照」（@Microsoft.KeyVault(...)）でも渡せる。
 */
import { SecretClient } from '@azure/keyvault-secrets';
import type { TokenCredential } from '@azure/identity';

export class SecretNotFoundError extends Error {
  constructor(readonly secretName: string) { super(`シークレットが見つかりません: ${secretName}`); this.name = 'SecretNotFoundError'; }
}
export class SecretUnavailableError extends Error {
  constructor(readonly secretName: string, readonly reason: 'disabled' | 'expired' | 'not-yet-valid' | 'forbidden' | 'empty') {
    super(`シークレットを使えません（${reason}）: ${secretName}`);
    this.name = 'SecretUnavailableError';
  }
}

/** Key Vault の URL（https://<name>.vault.azure.net）から SecretClient を作る。再試行（429 / 5xx）は SDK の既定に任せる。 */
export function createSecretClient(vaultUrl: string, credential: TokenCredential): SecretClient {
  if (!/^https:\/\/[a-z0-9-]{3,24}\.vault\.(azure\.net|azure\.cn|usgovcloudapi\.net)\/?$/i.test(vaultUrl)) throw new Error(`Key Vault の URL が不正です: ${vaultUrl}`);
  return new SecretClient(vaultUrl, credential);
}

/** getSecret だけを使う（テストで偽物を渡せるよう、SecretClient の一部の形にしておく）。 */
export type SecretReader = Pick<SecretClient, 'getSecret'>;

export interface SecretCacheOptions {
  /** キャッシュの有効期間（既定 5 分）。ローテーション後、最長でこの時間は古い値が使われる。 */
  ttlMs?: number;
  now?: () => number;
}

interface Entry { value: string; version?: string; expiresAt: number }

export class KeyVaultSecretCache {
  private readonly cache = new Map<string, Entry>();
  private readonly inflight = new Map<string, Promise<Entry>>();
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(private readonly client: SecretReader, o: SecretCacheOptions = {}) {
    this.ttlMs = o.ttlMs ?? 5 * 60_000;
    this.now = o.now ?? Date.now;
  }

  /** 最新版の値を返す（キャッシュが新しければ要求しない）。version を指定するとその版（版は不変なので期限なしでキャッシュ）。 */
  async get(name: string, o: { version?: string } = {}): Promise<string> {
    checkName(name);
    const key = o.version ? `${name}/${o.version}` : name;
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > this.now()) return hit.value;
    const pending = this.inflight.get(key);
    if (pending) return (await pending).value;
    const p = this.fetch(name, o.version).finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    const entry = await p;
    this.cache.set(key, entry);
    return entry.value;
  }

  /** 複数をまとめて取る（並列）。1 つでも失敗すれば例外。 */
  async getMany<K extends string>(names: readonly K[]): Promise<Record<K, string>> {
    const values = await Promise.all(names.map((n) => this.get(n)));
    return Object.fromEntries(names.map((n, i) => [n, values[i]])) as Record<K, string>;
  }

  /** ローテーションを検知したとき（認証エラーなど）にキャッシュを捨てて、次回読み直させる。 */
  invalidate(name?: string): void {
    if (!name) { this.cache.clear(); return; }
    for (const k of [...this.cache.keys()]) if (k === name || k.startsWith(`${name}/`)) this.cache.delete(k);
  }

  private async fetch(name: string, version?: string): Promise<Entry> {
    let secret;
    try {
      secret = await this.client.getSecret(name, version ? { version } : {});
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404) throw new SecretNotFoundError(name);
      // 無効化されたシークレットは 403（Operation get is not allowed on a disabled secret）。権限不足も 403 なのでメッセージで分ける。
      if (status === 403) throw new SecretUnavailableError(name, /disabled/i.test(String((e as Error).message)) ? 'disabled' : 'forbidden');
      throw e;
    }
    const p = secret.properties;
    const now = this.now();
    if (p.enabled === false) throw new SecretUnavailableError(name, 'disabled');
    if (p.expiresOn && p.expiresOn.getTime() <= now) throw new SecretUnavailableError(name, 'expired');
    if (p.notBefore && p.notBefore.getTime() > now) throw new SecretUnavailableError(name, 'not-yet-valid');
    if (secret.value === undefined || secret.value === '') throw new SecretUnavailableError(name, 'empty');
    // 期限付きのシークレットは、期限を過ぎてまでキャッシュしない
    const ttlEnd = version ? Number.POSITIVE_INFINITY : now + this.ttlMs;
    const expiresAt = Math.min(ttlEnd, p.expiresOn?.getTime() ?? Number.POSITIVE_INFINITY);
    return { value: secret.value, version: p.version, expiresAt };
  }
}

/** シークレット名は 1〜127 文字の英数字とハイフン。 */
function checkName(name: string): void {
  if (!/^[0-9a-zA-Z-]{1,127}$/.test(name)) throw new RangeError(`シークレット名が不正です（英数字とハイフン、127 文字まで）: ${name}`);
}
