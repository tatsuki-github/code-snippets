/**
 * Google Cloud Storage の操作（公式 SDK @google-cloud/storage・ADC）。鍵ファイル（JSON キー）は使わない。
 * 認証は ADC: Cloud Run / Cloud Functions ではアタッチしたサービスアカウント、ローカルでは
 * `gcloud auth application-default login`。バケット名・プロジェクト ID は引数か環境変数で渡す。
 * 提供: アップロード（contentType・ifGenerationMatch: 0 で上書き禁止）・Buffer へのダウンロード（404 → undefined）・
 * exists・接頭辞での一覧（autoPaginate: false と pageToken）・削除（ignoreNotFound）・V4 署名付き URL（最長 7 日）。
 * 再試行は SDK 既定（指数バックオフ）に任せる。アップロードは前提条件（ifGenerationMatch）付きのときだけ SDK が再試行する。
 */
import type { DownloadOptions, GetFilesOptions, GetSignedUrlConfig, SaveOptions } from '@google-cloud/storage';

/** File.delete の選択肢（SDK の DeleteOptions は index から公開されていないため、使う分だけ書く）。 */
export interface GcsDeleteOptions { ignoreNotFound?: boolean; ifGenerationMatch?: number | string }

/** SDK の File のうち、ここで使う部分（本物の File がそのまま当てはまる。テストでは偽物を渡す）。 */
export interface GcsFileLike {
  readonly name: string;
  metadata: { generation?: string | number; size?: string | number; contentType?: string; updated?: string; md5Hash?: string };
  save(data: Buffer | string, options?: SaveOptions): Promise<void>;
  download(options?: DownloadOptions): Promise<[Buffer]>;
  exists(): Promise<[boolean]>;
  delete(options?: GcsDeleteOptions): Promise<unknown>;
  getSignedUrl(config: GetSignedUrlConfig): Promise<[string]>;
}
/** SDK の Bucket のうち、ここで使う部分（`storage.bucket(name)` をそのまま渡せる）。 */
export interface GcsBucketLike {
  readonly name: string;
  file(name: string): GcsFileLike;
  getFiles(query: GetFilesOptions): Promise<[GcsFileLike[], { pageToken?: string } | null | undefined, unknown]>;
}

export class GcsError extends Error {
  constructor(message: string, readonly status?: number, options?: { cause?: unknown }) { super(message, options); this.name = 'GcsError'; }
}
/** ifGenerationMatch の前提条件が満たされなかった（412）。上書き禁止で既に存在する、または世代が変わった。 */
export class GcsPreconditionError extends GcsError { constructor(m: string, o?: { cause?: unknown }) { super(m, 412, o); this.name = 'GcsPreconditionError'; } }

/** SDK のエラー（GaxiosError 由来）から HTTP ステータスを取り出す。code と status のどちらかに入る。 */
export function gcsStatusOf(e: unknown): number | undefined {
  if (!e || typeof e !== 'object') return undefined;
  const { code, status } = e as { code?: unknown; status?: unknown };
  const n = typeof code === 'number' ? code : typeof status === 'number' ? status : Number(code);
  return Number.isInteger(n) && n >= 100 && n < 600 ? n : undefined;
}

const objectName = (name: string) => {
  // オブジェクト名は UTF-8 で 1〜1024 バイト。改行や先頭の ".well-known/acme-challenge/" などは別途制限があるが、ここでは最低限だけ確かめる。
  if (!name || Buffer.byteLength(name) > 1024 || /[\r\n]/.test(name) || name === '.' || name === '..') throw new RangeError(`オブジェクト名が不正です: ${JSON.stringify(name)}`);
  return name;
};

export interface UploadOptions {
  contentType: string;
  /** 既定 false: ifGenerationMatch: 0（存在しないときだけ作る）。true で上書きを許す。 */
  overwrite?: boolean;
  /** 既知の世代と一致するときだけ上書きする（楽観ロック）。overwrite より優先。 */
  ifGenerationMatch?: number | string;
  cacheControl?: string;
  /** 任意のメタデータ（x-goog-meta-*）。値は文字列。 */
  metadata?: Record<string, string>;
  /** 小さいデータ（目安 10 MB 未満）は false のほうが速い。既定は SDK に任せる。 */
  resumable?: boolean;
}

/** アップロードして世代（generation）を返す。前提条件が外れたら GcsPreconditionError。 */
export async function uploadObject(bucket: GcsBucketLike, name: string, data: Buffer | string, o: UploadOptions): Promise<{ generation?: string }> {
  const file = bucket.file(objectName(name));
  const ifGenerationMatch = o.ifGenerationMatch ?? (o.overwrite ? undefined : 0);
  try {
    await file.save(data, {
      contentType: o.contentType,
      resumable: o.resumable,
      metadata: { contentType: o.contentType, cacheControl: o.cacheControl, metadata: o.metadata },
      ...(ifGenerationMatch !== undefined ? { preconditionOpts: { ifGenerationMatch } } : {}),
    });
  } catch (e) {
    if (gcsStatusOf(e) === 412) throw new GcsPreconditionError(`gs://${bucket.name}/${name} の前提条件（ifGenerationMatch=${ifGenerationMatch}）が満たされません（既に存在するか、世代が変わりました）`, { cause: e });
    throw new GcsError(`gs://${bucket.name}/${name} のアップロードに失敗しました: ${(e as Error).message}`, gcsStatusOf(e), { cause: e });
  }
  const g = file.metadata.generation;
  return { generation: g === undefined ? undefined : String(g) };
}

/** Buffer にダウンロードする。存在しなければ undefined。大きいファイルは createReadStream を使う。 */
export async function downloadObject(bucket: GcsBucketLike, name: string): Promise<Buffer | undefined> {
  try {
    const [buf] = await bucket.file(objectName(name)).download();
    return buf;
  } catch (e) {
    if (gcsStatusOf(e) === 404) return undefined;
    throw new GcsError(`gs://${bucket.name}/${name} のダウンロードに失敗しました: ${(e as Error).message}`, gcsStatusOf(e), { cause: e });
  }
}

export async function objectExists(bucket: GcsBucketLike, name: string): Promise<boolean> {
  const [exists] = await bucket.file(objectName(name)).exists();
  return exists;
}

export interface ObjectSummary { name: string; size: number; contentType?: string; generation?: string; updated?: string }
export interface ListPage { items: ObjectSummary[]; nextPageToken?: string }

/** 接頭辞で 1 ページ分を一覧する（autoPaginate: false）。nextPageToken を次の呼び出しの pageToken に渡す。 */
export async function listObjects(bucket: GcsBucketLike, o: { prefix?: string; pageSize?: number; pageToken?: string; delimiter?: string } = {}): Promise<ListPage> {
  const pageSize = o.pageSize ?? 100;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 1000) throw new RangeError('pageSize は 1〜1000 の整数にしてください');
  const [files, next] = await bucket.getFiles({ prefix: o.prefix, delimiter: o.delimiter, maxResults: pageSize, pageToken: o.pageToken, autoPaginate: false });
  return {
    items: files.map((f) => ({
      name: f.name,
      size: Number(f.metadata.size ?? 0),
      contentType: f.metadata.contentType,
      generation: f.metadata.generation === undefined ? undefined : String(f.metadata.generation),
      updated: f.metadata.updated,
    })),
    nextPageToken: next?.pageToken || undefined,
  };
}

/** 接頭辞に一致するものを全件たどる（上限付き。暴走防止）。 */
export async function* iterateObjects(bucket: GcsBucketLike, prefix: string, o: { pageSize?: number; maxItems?: number } = {}): AsyncGenerator<ObjectSummary> {
  let token: string | undefined, n = 0;
  const max = o.maxItems ?? 100_000;
  do {
    const page = await listObjects(bucket, { prefix, pageSize: o.pageSize, pageToken: token });
    for (const item of page.items) { if (n++ >= max) return; yield item; }
    token = page.nextPageToken;
  } while (token);
}

/** 削除する。存在しなくても成功（冪等）。ifGenerationMatch を渡すとその世代のときだけ消す。 */
export async function deleteObject(bucket: GcsBucketLike, name: string, o: { ifGenerationMatch?: number | string } = {}): Promise<void> {
  try {
    await bucket.file(objectName(name)).delete({ ignoreNotFound: true, ...(o.ifGenerationMatch !== undefined ? { ifGenerationMatch: o.ifGenerationMatch } : {}) });
  } catch (e) {
    if (gcsStatusOf(e) === 412) throw new GcsPreconditionError(`gs://${bucket.name}/${name} の世代が一致しないため削除しませんでした`, { cause: e });
    throw new GcsError(`gs://${bucket.name}/${name} の削除に失敗しました: ${(e as Error).message}`, gcsStatusOf(e), { cause: e });
  }
}

/** V4 署名付き URL の最長有効期間（7 日 = 604,800 秒）。 */
export const MAX_V4_EXPIRES_SECONDS = 7 * 24 * 60 * 60;

export interface SignedUrlOptions {
  action: 'read' | 'write';
  /** 有効期間（秒）。1〜604800。既定 900（15 分）。 */
  expiresInSeconds?: number;
  /** write のとき、クライアントが送る Content-Type を固定する（一致しないと 403）。 */
  contentType?: string;
  /** read のとき、ダウンロード時のファイル名（Content-Disposition: attachment）。 */
  downloadFileName?: string;
  now?: () => number;
}

/**
 * V4 署名付き URL を作る。Cloud Run / Functions では鍵がないため、SDK が IAM Credentials API の signBlob で署名する。
 * そのためサービスアカウントに自分自身への「サービス アカウント トークン作成者」（roles/iam.serviceAccountTokenCreator）が要る。
 */
export async function createSignedUrl(bucket: GcsBucketLike, name: string, o: SignedUrlOptions): Promise<{ url: string; expiresAt: Date }> {
  const sec = o.expiresInSeconds ?? 900;
  if (!Number.isInteger(sec) || sec < 1 || sec > MAX_V4_EXPIRES_SECONDS) throw new RangeError(`expiresInSeconds は 1〜${MAX_V4_EXPIRES_SECONDS}（7 日）の整数にしてください`);
  const expiresAt = new Date((o.now?.() ?? Date.now()) + sec * 1000);
  const [url] = await bucket.file(objectName(name)).getSignedUrl({
    version: 'v4',
    action: o.action,
    expires: expiresAt,
    ...(o.action === 'write' && o.contentType ? { contentType: o.contentType } : {}),
    ...(o.action === 'read' && o.downloadFileName ? { promptSaveAs: o.downloadFileName } : {}),
  });
  return { url, expiresAt };
}
