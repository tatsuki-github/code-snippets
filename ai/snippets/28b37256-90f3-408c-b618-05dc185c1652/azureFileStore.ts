/**
 * ファイル保管の定番構成: 本体は Azure Blob Storage、メタデータ（持ち主・名前・サイズ・状態）は Cosmos DB。
 * azureBlobClient と azureCosmosClient（どちらも接続文字列・依存なし）の上に載せる薄い層。
 * 提供: サーバー経由のアップロード（Cosmos の保存に失敗したら Blob を消して巻き戻す）・ブラウザ直接アップロード用の SAS URL 発行と完了確認・
 * 期限つきダウンロード URL（持ち主だけ）・一覧・削除・ファイル名の無害化。
 */
import { BlobClient } from './azureBlobClient';
import { CosmosContainer, CosmosError, type CosmosItem } from './azureCosmosClient';

export interface StoredFile extends CosmosItem {
  /** パーティションキー（Cosmos のコンテナは '/ownerId' で作る） */
  ownerId: string;
  fileName: string;
  blobName: string;
  contentType: string;
  /** pending=直接アップロードの完了待ち / active=利用可 */
  status: 'pending' | 'active';
  size: number;
  createdAt: string;
}

export interface FileStoreOptions {
  blob: BlobClient;
  blobContainer: string;
  files: CosmosContainer<StoredFile>;
  /** ファイルの上限バイト数（既定 50 MB）。 */
  maxBytes?: number;
  /** 許可する Content-Type（既定は全部）。画像だけなら ['image/png', 'image/jpeg']。 */
  allowedTypes?: string[];
  now?: () => Date;
  newId?: () => string;
}

/** ファイル名から、パス区切り・制御文字・先頭のドットを取り除く（blob 名・Content-Disposition に安全）。 */
export function safeFileName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const base = name.split(/[\\/]/).pop()!.replace(/[\u0000-\u001f\u007f"<>:|?*]/g, '').replace(/^\.+/, '').trim();
  const out = base.slice(0, 120);
  if (!out) throw new RangeError('ファイル名が空です');
  return out;
}

export class FileStore {
  constructor(private readonly o: FileStoreOptions) {}
  private id() { return (this.o.newId ?? (() => crypto.randomUUID()))(); }
  private now() { return (this.o.now?.() ?? new Date()).toISOString(); }
  private check(contentType: string, size?: number) {
    if (this.o.allowedTypes && !this.o.allowedTypes.includes(contentType)) throw new RangeError(`許可されていないファイル形式です: ${contentType}`);
    if (size !== undefined && size > (this.o.maxBytes ?? 50 * 1024 * 1024)) throw new RangeError(`ファイルが大きすぎます（上限 ${this.o.maxBytes ?? 50 * 1024 * 1024} バイト）`);
  }

  /** サーバー経由のアップロード。Blob → Cosmos の順に保存し、Cosmos が失敗したら Blob を消す。 */
  async upload(ownerId: string, fileName: string, data: Uint8Array, contentType = 'application/octet-stream'): Promise<StoredFile> {
    this.check(contentType, data.byteLength);
    const id = this.id(), name = safeFileName(fileName), blobName = `${ownerId}/${id}/${name}`;
    await this.o.blob.upload(this.o.blobContainer, blobName, data, { contentType, overwrite: false });
    const rec: StoredFile = { id, ownerId, fileName: name, blobName, contentType, status: 'active', size: data.byteLength, createdAt: this.now() };
    try { await this.o.files.create(rec); } catch (e) { await this.o.blob.delete(this.o.blobContainer, blobName).catch(() => false); throw e; }
    return rec;
  }

  /** ブラウザから直接アップロードさせる: pending の記録と、書き込み専用・短命の SAS URL を返す。ブラウザは PUT（x-ms-blob-type: BlockBlob）する。 */
  async issueUploadUrl(ownerId: string, fileName: string, contentType: string, expectedSize?: number, sasOptions: { protocol?: 'https' | 'https,http'; expiresInSec?: number } = {}) {
    this.check(contentType, expectedSize);
    const id = this.id(), name = safeFileName(fileName), blobName = `${ownerId}/${id}/${name}`;
    const rec: StoredFile = { id, ownerId, fileName: name, blobName, contentType, status: 'pending', size: 0, createdAt: this.now() };
    await this.o.files.create(rec);
    const url = await this.o.blob.sasUrl(this.o.blobContainer, blobName, { permissions: 'cw', expiresInSec: sasOptions.expiresInSec ?? 600, protocol: sasOptions.protocol, contentType });
    return { id, uploadUrl: url, headers: { 'x-ms-blob-type': 'BlockBlob', 'content-type': contentType } };
  }
  /** 直接アップロードの完了を確認し、実際のサイズで active にする（上限超過・未アップロードは拒否して後始末）。 */
  async completeUpload(ownerId: string, id: string): Promise<StoredFile> {
    const rec = await this.o.files.read(id, ownerId);
    if (!rec) throw new CosmosError(`id=${id} が見つかりません`, 404);
    const p = await this.o.blob.properties(this.o.blobContainer, rec.blobName);
    if (!p) throw new CosmosError('ファイルがまだアップロードされていません', 409);
    try { this.check(p.contentType || rec.contentType, p.size); } catch (e) { await this.delete(ownerId, id); throw e; }
    return this.o.files.update(id, ownerId, (cur) => ({ ...cur, status: 'active', size: p.size }));
  }

  /** 持ち主のファイルだけ、期限つきのダウンロード URL を返す（他人の id は 404 と同じ）。 */
  async downloadUrl(ownerId: string, id: string, expiresInSec = 300, sasOptions: { protocol?: 'https' | 'https,http' } = {}): Promise<{ url: string; file: StoredFile }> {
    const rec = await this.o.files.read(id, ownerId);
    if (!rec || rec.status !== 'active') throw new CosmosError('ファイルが見つかりません', 404);
    const url = await this.o.blob.sasUrl(this.o.blobContainer, rec.blobName, { permissions: 'r', expiresInSec, protocol: sasOptions.protocol, contentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(rec.fileName)}`, contentType: rec.contentType });
    return { url, file: rec };
  }
  /** 持ち主のファイル一覧（新しい順）。 */
  async list(ownerId: string, maxItems = 200): Promise<StoredFile[]> {
    return this.o.files.query<StoredFile>('SELECT * FROM c WHERE c.ownerId = @o AND c.status = "active" ORDER BY c.createdAt DESC', [{ name: '@o', value: ownerId }], { partitionKey: ownerId, maxItems });
  }
  /** 削除（Blob → 記録の順。Blob の削除に失敗したら記録は残す）。なければ false。 */
  async delete(ownerId: string, id: string): Promise<boolean> {
    const rec = await this.o.files.read(id, ownerId);
    if (!rec) return false;
    await this.o.blob.delete(this.o.blobContainer, rec.blobName);
    return this.o.files.delete(id, ownerId);
  }
}
