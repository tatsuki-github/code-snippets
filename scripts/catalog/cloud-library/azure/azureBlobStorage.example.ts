// マネージド ID で Blob を読み書きし、ブラウザーへはユーザー委任 SAS の URL を渡す例（アカウントキーなし）。
// 事前に: az role assignment create --role "Storage Blob Data Contributor" --assignee <MI の principalId> \
//   --scope /subscriptions/<sub>/resourceGroups/<rg>/providers/Microsoft.Storage/storageAccounts/<acct>
import { createReadStream } from 'node:fs';
import { DefaultAzureCredential } from '@azure/identity';
import { AzureBlobStore, BlobAlreadyExistsError, createBlobServiceClient } from './azureBlobStorage';

const service = createBlobServiceClient(process.env.STORAGE_ACCOUNT_NAME!, new DefaultAzureCredential());
const store = new AzureBlobStore(service, 'reports', { maxSasMinutes: 60 });

// 1) 同じ名前の二重アップロードを防ぐ（冪等キーを名前に含めると再試行しても安全）
try {
  await store.upload('2026/11/summary.json', JSON.stringify({ total: 42 }), { contentType: 'application/json' });
} catch (e) {
  if (!(e instanceof BlobAlreadyExistsError)) throw e;
}

// 2) 大きなファイルは stream で
await store.uploadStream('2026/11/raw.csv', createReadStream('./raw.csv'), { contentType: 'text/csv', overwrite: true });

// 3) 読み込み（なければ undefined）
const summary = await store.download('2026/11/summary.json');
if (summary) console.log(JSON.parse(summary.data.toString('utf8')));

// 4) 一覧（API のページングにそのまま使える）
let token: string | undefined;
do {
  const page = await store.listPage('2026/11/', { pageSize: 500, continuationToken: token });
  for (const b of page.items) console.log(b.name, b.size);
  token = page.continuationToken;
} while (token);

// 5) ダウンロード用・アップロード用の一時 URL（ログに出さない。SAS は URL を知る人なら誰でも使える）
const { url: downloadUrl } = await store.createSasUrl('2026/11/raw.csv', { access: 'read', expiresInMinutes: 15, downloadFileName: '11月の生データ.csv' });
const { url: uploadUrl } = await store.createSasUrl('incoming/upload-123.png', { access: 'write', expiresInMinutes: 5 });
// ブラウザーでは: fetch(uploadUrl, { method: 'PUT', headers: { 'x-ms-blob-type': 'BlockBlob', 'content-type': 'image/png' }, body: file })
void downloadUrl; void uploadUrl;
