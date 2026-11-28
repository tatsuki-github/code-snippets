/**
 * AWS Secrets Manager の秘密を TTL つきでキャッシュして読む（AWS SDK for JavaScript v3・公式 SDK 版）。資格情報は既定のチェーン（IAM ロール）。
 * 提供: GetSecretValue の結果を TTL（既定 5 分）だけ保持・同時取得の重複排除（同じ秘密への並行呼び出しは 1 回の API 呼び出しにまとめる）・
 * JSON の秘密（RDS の {username,password,…} 等）の取り出し・ResourceNotFound → SecretNotFoundError・任意で取得失敗時に古い値を使う。
 * ローテーション後も TTL 以内は古い値が返るので、認証エラー時に invalidate() して取り直す。値はログ・エラーメッセージに出さない。
 */
import { GetSecretValueCommand, ResourceNotFoundException, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';

export function createSecretsManagerClient(region = process.env.AWS_REGION): SecretsManagerClient {
  if (!region) throw new Error('リージョンを引数か環境変数 AWS_REGION で指定してください');
  return new SecretsManagerClient({ region });
}

export class SecretNotFoundError extends Error {
  constructor(readonly secretId: string) { super(`秘密 ${secretId} が見つかりません（名前・ARN・リージョン・削除予定を確認）`); this.name = 'SecretNotFoundError'; }
}

export interface SecretCacheOptions {
  /** 保持時間（既定 5 分）。0 でキャッシュしない（重複排除だけ行う）。 */
  ttlMs?: number;
  /** 取得に失敗したとき、期限切れの値があればそれを返す（Secrets Manager の一時的な障害・スロットリング対策）。既定 false。 */
  staleIfError?: boolean;
  now?: () => number;
  onWarn?: (message: string) => void;
}

interface Entry { value: string | Uint8Array; versionId?: string; expiresAt: number }

export class SecretCache {
  private readonly cache = new Map<string, Entry>();
  private readonly inflight = new Map<string, Promise<Entry>>();
  constructor(readonly client: SecretsManagerClient, private readonly o: SecretCacheOptions = {}) {}

  private now() { return this.o.now?.() ?? Date.now(); }
  private keyOf(secretId: string, versionStage?: string) { return `${secretId}\u0000${versionStage ?? 'AWSCURRENT'}`; }

  private async load(secretId: string, versionStage?: string): Promise<Entry> {
    if (!secretId) throw new TypeError('secretId（名前か ARN）が必要です');
    const key = this.keyOf(secretId, versionStage);
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > this.now()) return hit;
    const running = this.inflight.get(key);
    if (running) return running;
    const p = (async () => {
      try {
        const res = await this.client.send(new GetSecretValueCommand({ SecretId: secretId, VersionStage: versionStage }));
        const value = res.SecretString ?? res.SecretBinary;
        if (value === undefined) throw new Error(`秘密 ${secretId} に値がありません`);
        const entry = { value, versionId: res.VersionId, expiresAt: this.now() + (this.o.ttlMs ?? 300_000) };
        if ((this.o.ttlMs ?? 300_000) > 0) this.cache.set(key, entry);
        return entry;
      } catch (e) {
        if (e instanceof ResourceNotFoundException || (e instanceof Error && e.name === 'ResourceNotFoundException')) {
          this.cache.delete(key);
          throw new SecretNotFoundError(secretId);
        }
        if (this.o.staleIfError && hit) {
          (this.o.onWarn ?? console.warn)(`秘密 ${secretId} の取得に失敗したため、期限切れの値を使います: ${e instanceof Error ? e.name : 'unknown'}`);
          return hit;
        }
        throw e;
      } finally {
        this.inflight.delete(key);
      }
    })();
    this.inflight.set(key, p);
    return p;
  }

  /** 文字列の秘密。SecretBinary で保存されたものは UTF-8 として読む。 */
  async getString(secretId: string, o: { versionStage?: string } = {}): Promise<string> {
    const { value } = await this.load(secretId, o.versionStage);
    return typeof value === 'string' ? value : Buffer.from(value).toString('utf8');
  }

  /** バイナリの秘密（証明書・鍵ファイル等）。 */
  async getBinary(secretId: string, o: { versionStage?: string } = {}): Promise<Buffer> {
    const { value } = await this.load(secretId, o.versionStage);
    return typeof value === 'string' ? Buffer.from(value, 'utf8') : Buffer.from(value);
  }

  /** JSON の秘密を読む。壊れていてもエラーに値を含めない。 */
  async getJson<T = Record<string, unknown>>(secretId: string, o: { versionStage?: string } = {}): Promise<T> {
    const s = await this.getString(secretId, o);
    try { return JSON.parse(s) as T; } catch { throw new Error(`秘密 ${secretId} は JSON ではありません`); }
  }

  /** JSON の秘密から 1 項目を文字列で取り出す（無ければエラー）。 */
  async getField(secretId: string, field: string, o: { versionStage?: string } = {}): Promise<string> {
    const obj = await this.getJson<Record<string, unknown>>(secretId, o);
    const v = obj[field];
    if (v === undefined || v === null || typeof v === 'object') throw new Error(`秘密 ${secretId} に項目 ${field} がありません`);
    return String(v);
  }

  /** キャッシュを捨てる（引数なしで全部）。認証エラー＝ローテーション済みの可能性があるときに呼ぶ。 */
  invalidate(secretId?: string): void {
    if (secretId === undefined) { this.cache.clear(); return; }
    for (const k of [...this.cache.keys()]) if (k.startsWith(`${secretId}\u0000`)) this.cache.delete(k);
  }
}
