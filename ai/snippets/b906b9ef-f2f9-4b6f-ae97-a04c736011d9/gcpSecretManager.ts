/**
 * Secret Manager からの秘密の値の取得（公式 SDK @google-cloud/secret-manager・ADC）。鍵ファイルは使わない。
 * 認証は ADC: Cloud Run / Functions ではアタッチしたサービスアカウント（roles/secretmanager.secretAccessor）、
 * ローカルでは `gcloud auth application-default login`。プロジェクト ID は引数か環境変数で渡す。
 * 提供: accessSecretVersion（latest か版番号）・CRC32C の検証（payload.dataCrc32c がある場合）・TTL キャッシュ（同時取得はまとめる）・
 * NOT_FOUND / 無効化された版のエラー。値はログに出さない（エラーメッセージにも入れない）。再試行は SDK 既定に任せる。
 */
import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

/** SDK の応答のうち、ここで使う部分（dataCrc32c は int64 のため number・string・Long のいずれかで届く）。 */
export interface AccessSecretVersionResult {
  name?: string | null;
  payload?: { data?: Uint8Array | string | null; dataCrc32c?: number | string | { toString(): string } | null } | null;
}
/** SDK の SecretManagerServiceClient のうち、ここで使う部分（本物をそのまま渡せる）。 */
export interface SecretAccessorLike {
  accessSecretVersion(request: { name: string }): Promise<[AccessSecretVersionResult, ...unknown[]]>;
}

export class SecretAccessError extends Error {
  constructor(message: string, readonly code?: number, options?: { cause?: unknown }) { super(message, options); this.name = 'SecretAccessError'; }
}
/** シークレットか版が存在しない（gRPC NOT_FOUND = 5）。 */
export class SecretNotFoundError extends SecretAccessError { constructor(m: string, o?: { cause?: unknown }) { super(m, 5, o); this.name = 'SecretNotFoundError'; } }
/** 版が無効化・破棄されている（FAILED_PRECONDITION = 9）。 */
export class SecretVersionUnavailableError extends SecretAccessError { constructor(m: string, o?: { cause?: unknown }) { super(m, 9, o); this.name = 'SecretVersionUnavailableError'; } }
/** 受け取ったデータの CRC32C が一致しない（転送中の破損）。 */
export class SecretIntegrityError extends SecretAccessError { constructor(m: string) { super(m); this.name = 'SecretIntegrityError'; } }

// CRC32C（Castagnoli、反転多項式 0x82F63B78）のテーブル。
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0x82f63b78 : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
/** CRC32C を計算する（符号なし 32 ビット整数）。 */
export function crc32c(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const SECRET_ID = /^[A-Za-z0-9_-]{1,255}$/;
/** projects/{p}/secrets/{s}/versions/{v} を組み立てる。完全な名前を渡したらそのまま検証して返す。 */
export function secretVersionName(projectId: string, secret: string, version: string = 'latest'): string {
  const full = /^projects\/([^/]+)\/secrets\/([^/]+)\/versions\/([^/]+)$/.exec(secret);
  const [p, s, v] = full ? [full[1]!, full[2]!, full[3]!] : [projectId, secret, version];
  if (!p || !/^[a-z0-9.:-]+$/i.test(p)) throw new RangeError('プロジェクト ID が不正です');
  if (!SECRET_ID.test(s)) throw new RangeError(`シークレット名が不正です（英数字・_・- で 255 文字まで）: ${s}`);
  if (v !== 'latest' && !/^[1-9][0-9]*$/.test(v)) throw new RangeError(`版は latest か 1 以上の番号にしてください: ${v}`);
  return `projects/${p}/secrets/${s}/versions/${v}`;
}

const codeOf = (e: unknown) => (e && typeof e === 'object' && typeof (e as { code?: unknown }).code === 'number' ? (e as { code: number }).code : undefined);

/** 1 回取得して CRC32C を検証し、バイト列を返す（キャッシュなし）。 */
export async function accessSecretBytes(client: SecretAccessorLike, name: string): Promise<{ data: Uint8Array; versionName: string }> {
  let res: AccessSecretVersionResult;
  try {
    [res] = await client.accessSecretVersion({ name });
  } catch (e) {
    const code = codeOf(e);
    if (code === 5) throw new SecretNotFoundError(`${name} が見つかりません（シークレット名・版・プロジェクトを確認してください）`, { cause: e });
    if (code === 9) throw new SecretVersionUnavailableError(`${name} は無効化または破棄されています`, { cause: e });
    if (code === 7) throw new SecretAccessError(`${name} を読む権限がありません（roles/secretmanager.secretAccessor が必要です）`, 7, { cause: e });
    throw new SecretAccessError(`${name} の取得に失敗しました: ${(e as Error).message}`, code, { cause: e });
  }
  const raw = res.payload?.data;
  const data = raw == null ? new Uint8Array() : typeof raw === 'string' ? Buffer.from(raw, 'utf8') : raw;
  const expected = res.payload?.dataCrc32c;
  if (expected !== undefined && expected !== null) {
    const want = Number(String(expected));
    if (!Number.isSafeInteger(want) || crc32c(data) !== want) throw new SecretIntegrityError(`${name} の CRC32C が一致しません（転送中に破損した可能性があります）`);
  }
  return { data, versionName: res.name ?? name };
}

export interface SecretCacheOptions {
  projectId: string;
  /** キャッシュの有効期間（既定 5 分）。latest のローテーションがこの時間で反映される。 */
  ttlMs?: number;
  now?: () => number;
}

/** TTL 付きのキャッシュ。プロセスで 1 つ作り、起動時ではなく使う時に取得する（ローテーションに追従するため）。 */
export class SecretCache {
  private readonly entries = new Map<string, { expiresAt: number; value: Promise<{ data: Uint8Array; versionName: string }> }>();
  constructor(private readonly client: SecretAccessorLike, private readonly o: SecretCacheOptions) {
    if (o.ttlMs !== undefined && (!Number.isFinite(o.ttlMs) || o.ttlMs < 0)) throw new RangeError('ttlMs は 0 以上にしてください');
  }

  /** バイト列を返す。同じ名前の取得が同時に来たら 1 回の呼び出しにまとめる。失敗はキャッシュしない。 */
  async getBytes(secret: string, version = 'latest'): Promise<Uint8Array> {
    return (await this.getWithVersion(secret, version)).data;
  }
  /** 実際に返した版の名前（latest がどの版だったか）も返す。 */
  async getWithVersion(secret: string, version = 'latest'): Promise<{ data: Uint8Array; versionName: string }> {
    const name = secretVersionName(this.o.projectId, secret, version);
    const now = this.o.now?.() ?? Date.now();
    const hit = this.entries.get(name);
    if (hit && hit.expiresAt > now) return hit.value;
    const value = accessSecretBytes(this.client, name);
    this.entries.set(name, { expiresAt: now + (this.o.ttlMs ?? 5 * 60_000), value });
    value.catch(() => { if (this.entries.get(name)?.value === value) this.entries.delete(name); });
    return value;
  }
  async getString(secret: string, version = 'latest'): Promise<string> {
    return new TextDecoder('utf-8', { fatal: true }).decode(await this.getBytes(secret, version));
  }
  /** JSON として解析する（解析失敗時も値はメッセージに含めない）。 */
  async getJson<T = unknown>(secret: string, version = 'latest'): Promise<T> {
    const text = await this.getString(secret, version);
    try { return JSON.parse(text) as T; } catch { throw new SecretAccessError(`${secret} の値が JSON ではありません`); }
  }
  /** 認証エラーなどで値の更新を疑うとき、キャッシュを捨てる（引数なしで全部）。 */
  invalidate(secret?: string, version = 'latest'): void {
    if (secret === undefined) this.entries.clear();
    else this.entries.delete(secretVersionName(this.o.projectId, secret, version));
  }
}

/**
 * ADC の SecretManagerServiceClient でキャッシュを作る。プロジェクト ID は引数 → GOOGLE_CLOUD_PROJECT → ADC の順に決める。
 * テストや既存のクライアントを使い回すときは client を渡す。
 */
export async function createSecretCache(o: { projectId?: string; ttlMs?: number; client?: SecretAccessorLike & { getProjectId(): Promise<string> } } = {}): Promise<SecretCache> {
  const client = o.client ?? new SecretManagerServiceClient();
  const projectId = o.projectId || process.env.GOOGLE_CLOUD_PROJECT || (await client.getProjectId());
  return new SecretCache(client, { projectId, ttlMs: o.ttlMs });
}
