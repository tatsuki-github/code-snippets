/**
 * Azure Blob Storage を公式 SDK（@azure/storage-blob）+ Microsoft Entra ID（マネージド ID）で使う。アカウントキーは使わない。
 * ※ 接続文字列・共有キーで REST を直接呼ぶ版（pc-library の azureBlobClient.ts）とは別物。ストレージの「共有キー アクセス」を無効にしても動く。
 * 提供: アップロード（Buffer / stream・Content-Type・上書き禁止 If-None-Match: *）・Buffer へのダウンロード（404 → undefined・サイズ上限）・
 *       exists・接頭辞での一覧（継続トークン）・冪等な削除・ユーザー委任 SAS（読み取り / 書き込み。開始時刻は時計ずれ分さかのぼる・期限の上限）。
 * 必要なロール: Storage Blob Data Contributor（読み書き。SAS 用のユーザー委任キーの取得も含む）。SAS だけを発行する ID なら Storage Blob Delegator。
 */
import type { Readable } from 'node:stream';
import {
  BlobSASPermissions,
  BlobServiceClient,
  SASProtocol,
  generateBlobSASQueryParameters,
  type ContainerClient,
  type UserDelegationKey,
} from '@azure/storage-blob';
import type { TokenCredential } from '@azure/identity';

/** アカウント名（3〜24 文字の英小文字・数字）から BlobServiceClient を作る。アプリ全体で使い回す。 */
export function createBlobServiceClient(accountName: string, credential: TokenCredential): BlobServiceClient {
  if (!/^[a-z0-9]{3,24}$/.test(accountName)) throw new Error(`ストレージ アカウント名が不正です: ${accountName}`);
  // 一時的な失敗（408 / 429 / 5xx）の再試行は SDK の既定（指数バックオフ・既定 4 回）に任せる。
  return new BlobServiceClient(`https://${accountName}.blob.core.windows.net`, credential);
}

export class BlobAlreadyExistsError extends Error {
  constructor(readonly blobName: string) { super(`Blob がすでにあります（上書き禁止）: ${blobName}`); this.name = 'BlobAlreadyExistsError'; }
}
export class BlobTooLargeError extends Error {
  constructor(readonly blobName: string, readonly size: number, readonly maxBytes: number) {
    super(`Blob が大きすぎます（${size} > ${maxBytes} バイト）: ${blobName}`); this.name = 'BlobTooLargeError';
  }
}

const statusOf = (e: unknown) => (e && typeof e === 'object' ? (e as { statusCode?: number }).statusCode : undefined);
const codeOf = (e: unknown) => (e && typeof e === 'object' ? (e as { code?: string }).code : undefined);

export interface UploadOptions {
  contentType?: string;
  /** false（既定）なら同名があると BlobAlreadyExistsError。true で上書き。 */
  overwrite?: boolean;
  metadata?: Record<string, string>;
  cacheControl?: string;
}
export interface BlobSummary { name: string; size: number; contentType?: string; lastModified: Date; etag: string }
export interface SasOptions {
  /** read: 読み取りのみ / write: 作成と書き込み（ブラウザーから直接 PUT させる）。 */
  access: 'read' | 'write';
  /** 有効期間（分）。既定は read 15 分・write 10 分。maxSasMinutes を超えると例外。 */
  expiresInMinutes?: number;
  /** ダウンロード時のファイル名を付ける（Content-Disposition）。 */
  downloadFileName?: string;
}

const SKEW_MS = 5 * 60_000; // 時計ずれ対策: 開始時刻を 5 分さかのぼる
const MAX_DELEGATION_MS = 7 * 24 * 60 * 60_000; // ユーザー委任キーの最長有効期間（7 日）

export class AzureBlobStore {
  private readonly container: ContainerClient;
  private delegationKey?: UserDelegationKey;

  constructor(
    private readonly service: BlobServiceClient,
    readonly containerName: string,
    private readonly o: { now?: () => Date; maxSasMinutes?: number; maxDownloadBytes?: number } = {},
  ) {
    this.container = service.getContainerClient(containerName);
  }

  private now() { return this.o.now?.() ?? new Date(); }

  /** Buffer / 文字列をアップロードする。大きいデータは SDK が自動でブロックに分けて並列に送る。 */
  async upload(blobName: string, data: Buffer | string, o: UploadOptions = {}): Promise<{ etag: string }> {
    const body = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
    return this.put(blobName, o, (client, opts) => client.uploadData(body, opts));
  }

  /** stream をアップロードする（ファイル全体をメモリに載せない）。bufferSize × maxConcurrency がメモリ使用量の目安。 */
  async uploadStream(blobName: string, stream: Readable, o: UploadOptions & { bufferSize?: number; maxConcurrency?: number } = {}): Promise<{ etag: string }> {
    return this.put(blobName, o, (client, opts) => client.uploadStream(stream, o.bufferSize ?? 4 * 1024 * 1024, o.maxConcurrency ?? 4, opts));
  }

  private async put(
    blobName: string,
    o: UploadOptions,
    send: (
      client: ReturnType<ContainerClient['getBlockBlobClient']>,
      opts: { blobHTTPHeaders: { blobContentType?: string; blobCacheControl?: string }; metadata?: Record<string, string>; conditions?: { ifNoneMatch: string } },
    ) => Promise<{ etag?: string }>,
  ): Promise<{ etag: string }> {
    const client = this.container.getBlockBlobClient(checkName(blobName));
    try {
      const res = await send(client, {
        blobHTTPHeaders: { blobContentType: o.contentType ?? 'application/octet-stream', blobCacheControl: o.cacheControl },
        metadata: o.metadata,
        // If-None-Match: * … 同名の Blob があれば失敗させる（競合する 2 つの書き込みの片方だけが成功する）
        conditions: o.overwrite ? undefined : { ifNoneMatch: '*' },
      });
      return { etag: res.etag ?? '' };
    } catch (e) {
      const s = statusOf(e), c = codeOf(e);
      // 単発の PUT は 409 BlobAlreadyExists、ブロック分割時の確定（Put Block List）は 412 ConditionNotMet になる
      if (!o.overwrite && ((s === 409 && (!c || c === 'BlobAlreadyExists')) || (s === 412 && (!c || c === 'ConditionNotMet')))) throw new BlobAlreadyExistsError(blobName);
      throw e;
    }
  }

  /** Buffer に読み込む。なければ undefined。maxDownloadBytes（既定 100 MiB）を超える Blob は stream で扱う前提で例外。 */
  async download(blobName: string): Promise<{ data: Buffer; contentType?: string; etag: string } | undefined> {
    const client = this.container.getBlobClient(checkName(blobName));
    const max = this.o.maxDownloadBytes ?? 100 * 1024 * 1024;
    for (let attempt = 1; ; attempt++) {
      let props;
      try {
        props = await client.getProperties();
      } catch (e) {
        if (statusOf(e) === 404) return undefined;
        throw e;
      }
      const size = props.contentLength ?? 0;
      if (size > max) throw new BlobTooLargeError(blobName, size, max);
      try {
        // 読んでいる途中で書き換わった Blob を混ぜないよう、プロパティを取った版（ETag）に固定して読む
        const data = await client.downloadToBuffer(0, undefined, { conditions: { ifMatch: props.etag } });
        return { data, contentType: props.contentType, etag: props.etag ?? '' };
      } catch (e) {
        if (statusOf(e) === 404) return undefined;
        if (statusOf(e) === 412 && attempt < 3) continue; // 直前に更新された。最新を読み直す
        throw e;
      }
    }
  }

  async exists(blobName: string): Promise<boolean> {
    return this.container.getBlobClient(checkName(blobName)).exists();
  }

  /** 接頭辞で 1 ページ分を一覧する。continuationToken を次の呼び出しに渡す。'/' は区切りではなく名前の一部として扱う（フラット一覧）。 */
  async listPage(prefix: string, o: { continuationToken?: string; pageSize?: number } = {}): Promise<{ items: BlobSummary[]; continuationToken?: string }> {
    const pager = this.container.listBlobsFlat({ prefix }).byPage({ continuationToken: o.continuationToken, maxPageSize: o.pageSize ?? 1000 });
    const { value, done } = await pager.next();
    if (done || !value) return { items: [] };
    return {
      items: value.segment.blobItems.map((b) => ({
        name: b.name,
        size: b.properties.contentLength ?? 0,
        contentType: b.properties.contentType,
        lastModified: b.properties.lastModified,
        etag: b.properties.etag,
      })),
      continuationToken: value.continuationToken || undefined,
    };
  }

  /** 削除（スナップショットごと）。なかった場合は false（冪等）。 */
  async delete(blobName: string): Promise<boolean> {
    const res = await this.container.getBlobClient(checkName(blobName)).deleteIfExists({ deleteSnapshots: 'include' });
    return res.succeeded;
  }

  /**
   * ユーザー委任 SAS の URL を発行する（アカウントキー不要。資格情報の ID で署名され、ロールを外せば無効にできる）。
   * キーは有効期限の近くまでキャッシュして使い回す（getUserDelegationKey は都度呼ぶと遅い）。
   */
  async createSasUrl(blobName: string, o: SasOptions): Promise<{ url: string; expiresOn: Date }> {
    const minutes = o.expiresInMinutes ?? (o.access === 'read' ? 15 : 10);
    const maxMinutes = Math.min(this.o.maxSasMinutes ?? 24 * 60, MAX_DELEGATION_MS / 60_000 - 10);
    if (!(minutes > 0) || minutes > maxMinutes) throw new RangeError(`SAS の有効期間は 1〜${maxMinutes} 分にしてください: ${minutes}`);
    const now = this.now();
    const startsOn = new Date(now.getTime() - SKEW_MS);
    const expiresOn = new Date(now.getTime() + minutes * 60_000);
    const key = await this.getDelegationKey(startsOn, expiresOn);
    const sas = generateBlobSASQueryParameters(
      {
        containerName: this.containerName,
        blobName: checkName(blobName),
        permissions: BlobSASPermissions.parse(o.access === 'read' ? 'r' : 'cw'),
        startsOn,
        expiresOn,
        protocol: SASProtocol.Https,
        contentDisposition: o.downloadFileName ? `attachment; filename*=UTF-8''${encodeURIComponent(o.downloadFileName)}` : undefined,
      },
      key,
      this.service.accountName,
    ).toString();
    return { url: `${this.container.getBlobClient(blobName).url}?${sas}`, expiresOn };
  }

  private async getDelegationKey(startsOn: Date, expiresOn: Date): Promise<UserDelegationKey> {
    const cached = this.delegationKey;
    if (cached && cached.signedStartsOn <= startsOn && cached.signedExpiresOn >= expiresOn) return cached;
    // 余裕を持って 1 日（最長 7 日まで）有効なキーを取る
    const keyExpires = new Date(Math.min(startsOn.getTime() + MAX_DELEGATION_MS, Math.max(expiresOn.getTime(), startsOn.getTime() + 24 * 60 * 60_000)));
    this.delegationKey = await this.service.getUserDelegationKey(startsOn, keyExpires);
    return this.delegationKey;
  }
}

/** Blob 名の検査（空・1024 文字超・末尾の '.' や '/'・制御文字を拒否）。 */
function checkName(name: string): string {
  // eslint-disable-next-line no-control-regex
  if (!name || name.length > 1024 || /[\u0000-\u001f\u007f\\]/.test(name) || /[./]$/.test(name) || name.startsWith('/')) {
    throw new RangeError(`Blob 名が不正です: ${JSON.stringify(name)}`);
  }
  return name;
}
