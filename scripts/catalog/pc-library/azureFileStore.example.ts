import { BlobClient } from './azureBlobClient';
import { CosmosClient } from './azureCosmosClient';
import { FileStore, type StoredFile } from './azureFileStore';

const blob = new BlobClient({ connectionString: process.env.AZURE_STORAGE_CONNECTION_STRING! });
const cosmos = new CosmosClient({ connectionString: process.env.COSMOS_CONNECTION_STRING! });

// 初回だけ: コンテナを作る（Cosmos のパーティションキーは '/ownerId'）
await blob.createContainerIfNotExists('files');
await cosmos.createDatabaseIfNotExists('app');
const files = await cosmos.database('app').createContainerIfNotExists<StoredFile>('files', '/ownerId');

const store = new FileStore({ blob, blobContainer: 'files', files, maxBytes: 10 * 1024 * 1024, allowedTypes: ['image/png', 'image/jpeg', 'application/pdf'] });

// A) サーバー経由（小さなファイル）。ownerId はログイン中のユーザー ID（リクエストの値ではなく、認証済みのセッションから）
const saved = await store.upload('user-1', '請求書.pdf', new Uint8Array([37, 80, 68, 70]), 'application/pdf');

// B) ブラウザから直接（大きなファイル）: URL を渡す → ブラウザが PUT → 完了を確認する
const { id, uploadUrl, headers } = await store.issueUploadUrl('user-1', 'photo.png', 'image/png', 2_000_000);
// ブラウザ: await fetch(uploadUrl, { method: 'PUT', headers, body: file })
// そのあとサーバーへ「完了」を通知: await store.completeUpload('user-1', id)

console.log(await store.list('user-1'));
const { url } = await store.downloadUrl('user-1', saved.id); // 5 分だけ有効・持ち主だけ
console.log(url, id, uploadUrl, headers);
await store.delete('user-1', saved.id);
