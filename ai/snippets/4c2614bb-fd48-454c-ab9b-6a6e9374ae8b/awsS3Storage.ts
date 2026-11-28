/**
 * Amazon S3 のオブジェクト操作（AWS SDK for JavaScript v3・公式 SDK 版）。
 * 資格情報は既定のチェーン（Lambda / ECS / EC2 の IAM ロール、ローカルは AWS_PROFILE 等）に任せ、コードにキーを書かない。
 * 提供: put（Content-Type・IfNoneMatch '*' で上書き禁止）・get を Buffer で・head で存在確認（404 → undefined）・
 * paginateListObjectsV2 での一覧・削除・getSignedUrl による署名付き GET / PUT（有効期限は最大 7 日）。
 * 再試行（スロットリング・5xx）は SDK 既定（standard・3 回）に任せ、ここでは重ねない。
 */
import {
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, paginateListObjectsV2,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

/** SigV4 の署名付き URL の有効期限の上限（7 日）。IAM ロールの一時資格情報では、セッションの失効時刻で先に切れる。 */
export const S3_PRESIGN_MAX_SECONDS = 7 * 24 * 60 * 60;

/** リージョンは引数か AWS_REGION。資格情報は渡さない（既定のチェーン）。 */
export function createS3Client(region = process.env.AWS_REGION, extra: Omit<S3ClientConfig, 'region' | 'credentials'> = {}): S3Client {
  if (!region) throw new Error('リージョンを引数か環境変数 AWS_REGION で指定してください');
  return new S3Client({ region, ...extra });
}

/** IfNoneMatch '*' の put で、同じキーが既にある（412 PreconditionFailed）。 */
export class S3ObjectExistsError extends Error {
  constructor(readonly bucket: string, readonly key: string) { super(`s3://${bucket}/${key} は既に存在します（上書き禁止）`); this.name = 'S3ObjectExistsError'; }
}

export interface S3ObjectInfo { key: string; size: number; etag?: string; lastModified?: Date; contentType?: string; metadata?: Record<string, string> }
export interface S3GetResult extends S3ObjectInfo { body: Buffer }
export interface S3PutOptions {
  contentType?: string;
  /** false で上書きを禁止する（IfNoneMatch: '*'。既にあれば S3ObjectExistsError）。既定 true。 */
  overwrite?: boolean;
  /** x-amz-meta-*。キーは小文字で返ってくる。ASCII 以外はヘッダーに入らないので避ける。 */
  metadata?: Record<string, string>;
  cacheControl?: string;
}

const statusOf = (e: unknown) => (e as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata?.httpStatusCode;
const nameOf = (e: unknown) => (e instanceof Error ? e.name : undefined);
const isNotFound = (e: unknown) => statusOf(e) === 404 || nameOf(e) === 'NotFound' || nameOf(e) === 'NoSuchKey';

function checkKey(key: string): string {
  if (!key || key.startsWith('/') || Buffer.byteLength(key, 'utf8') > 1024) throw new RangeError(`オブジェクトキーが不正です（空・先頭の / ・1024 バイト超）: ${key}`);
  return key;
}
function checkExpires(seconds: number): number {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > S3_PRESIGN_MAX_SECONDS) throw new RangeError(`有効期限は 1〜${S3_PRESIGN_MAX_SECONDS} 秒の整数で指定してください: ${seconds}`);
  return seconds;
}

export class S3Storage {
  constructor(readonly client: S3Client, readonly bucket: string) {
    if (!bucket) throw new Error('バケット名が必要です');
  }

  /** アップロードする。overwrite: false なら作成のみ（同時に 2 つが作ろうとしても片方だけ成功する）。 */
  async put(key: string, body: Buffer | Uint8Array | string, o: S3PutOptions = {}): Promise<{ etag?: string; versionId?: string }> {
    try {
      const res = await this.client.send(new PutObjectCommand({
        Bucket: this.bucket, Key: checkKey(key), Body: body,
        ContentType: o.contentType ?? (typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/octet-stream'),
        CacheControl: o.cacheControl, Metadata: o.metadata,
        ...(o.overwrite === false ? { IfNoneMatch: '*' } : {}),
      }));
      return { etag: res.ETag, versionId: res.VersionId };
    } catch (e) {
      // 412 = 既にある。409 ConditionalRequestConflict（同じキーへの同時書き込み）は再試行してよい失敗なのでそのまま投げる。
      if (o.overwrite === false && (statusOf(e) === 412 || nameOf(e) === 'PreconditionFailed')) throw new S3ObjectExistsError(this.bucket, key);
      throw e;
    }
  }

  /** 中身を Buffer で読む。無ければ undefined。大きいファイルはストリームのまま扱う（ここは全部メモリに載せる）。 */
  async get(key: string): Promise<S3GetResult | undefined> {
    try {
      const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: checkKey(key) }));
      const bytes = res.Body ? await res.Body.transformToByteArray() : new Uint8Array();
      return {
        key, body: Buffer.from(bytes), size: res.ContentLength ?? bytes.byteLength, etag: res.ETag,
        lastModified: res.LastModified, contentType: res.ContentType, metadata: res.Metadata,
      };
    } catch (e) {
      if (isNotFound(e)) return undefined;
      throw e;
    }
  }

  /** 存在確認とメタデータ。HEAD は本文が無いので 404 は NotFound（NoSuchKey ではない）で返る。 */
  async head(key: string): Promise<S3ObjectInfo | undefined> {
    try {
      const res = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: checkKey(key) }));
      return { key, size: res.ContentLength ?? 0, etag: res.ETag, lastModified: res.LastModified, contentType: res.ContentType, metadata: res.Metadata };
    } catch (e) {
      if (isNotFound(e)) return undefined;
      throw e;
    }
  }

  async exists(key: string): Promise<boolean> { return (await this.head(key)) !== undefined; }

  /** prefix 配下を順に列挙する（1 ページ最大 1000 件、ContinuationToken は SDK のページネーターが辿る）。 */
  async *list(prefix = '', o: { pageSize?: number; startAfter?: string } = {}): AsyncGenerator<S3ObjectInfo> {
    const pages = paginateListObjectsV2({ client: this.client, pageSize: o.pageSize }, { Bucket: this.bucket, Prefix: prefix, StartAfter: o.startAfter });
    for await (const page of pages) {
      for (const c of page.Contents ?? []) {
        if (c.Key) yield { key: c.Key, size: c.Size ?? 0, etag: c.ETag, lastModified: c.LastModified };
      }
    }
  }

  /** 削除する。無いキーでも成功する（S3 の DELETE は冪等）。 */
  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: checkKey(key) }));
  }

  /** ダウンロード用の署名付き GET。downloadName を渡すと Content-Disposition: attachment で保存名を指定する。 */
  presignGet(key: string, expiresInSeconds = 900, o: { downloadName?: string } = {}): Promise<string> {
    const disposition = o.downloadName ? `attachment; filename*=UTF-8''${encodeURIComponent(o.downloadName)}` : undefined;
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: checkKey(key), ResponseContentDisposition: disposition }), { expiresIn: checkExpires(expiresInSeconds) });
  }

  /**
   * ブラウザから直接アップロードさせる署名付き PUT。contentType を署名に含めるので、
   * 送信側は同じ Content-Type ヘッダーで PUT する必要がある（違えば 403 SignatureDoesNotMatch）。
   */
  presignPut(key: string, contentType: string, expiresInSeconds = 900): Promise<string> {
    return getSignedUrl(this.client, new PutObjectCommand({ Bucket: this.bucket, Key: checkKey(key), ContentType: contentType }), {
      expiresIn: checkExpires(expiresInSeconds), signableHeaders: new Set(['content-type']),
    });
  }
}
