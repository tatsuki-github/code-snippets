import { BlobClient } from './azureBlobClient';

// 接続文字列は Azure Portal のストレージアカウント →「アクセスキー」から。環境変数で渡す:
//   AZURE_STORAGE_CONNECTION_STRING='DefaultEndpointsProtocol=https;AccountName=…;AccountKey=…;EndpointSuffix=core.windows.net'
// ローカル開発は Azurite（UseDevelopmentStorage=true）でも動く。
const blob = new BlobClient({ connectionString: process.env.AZURE_STORAGE_CONNECTION_STRING! });

await blob.createContainerIfNotExists('uploads'); // 小文字・数字・ハイフンのみ

await blob.upload('uploads', 'reports/2026/11.csv', 'a,b\n1,2\n', { contentType: 'text/csv', metadata: { owner: 'u1' } });
console.log(await blob.downloadText('uploads', 'reports/2026/11.csv'));
console.log(await blob.properties('uploads', 'reports/2026/11.csv')); // サイズ・ETag・メタデータ

for await (const b of blob.list('uploads', { prefix: 'reports/' })) console.log(b.name, b.size);

// ブラウザから直接アップロードさせる（サーバーを経由しない）: 書き込み専用・10 分の SAS URL
const put = await blob.sasUrl('uploads', 'users/u1/photo.png', { permissions: 'cw', expiresInSec: 600 });
// ブラウザ側: await fetch(put, { method: 'PUT', headers: { 'x-ms-blob-type': 'BlockBlob', 'content-type': 'image/png' }, body: file });
//   ※ ストレージアカウントの CORS（許可する Origin・PUT・x-ms-blob-type ヘッダー）の設定が必要
// ダウンロード用（読み取り専用・5 分・保存名を指定）
const get = await blob.sasUrl('uploads', 'reports/2026/11.csv', { permissions: 'r', expiresInSec: 300, contentDisposition: 'attachment; filename="11月.csv"' });
console.log(put, get);

await blob.delete('uploads', 'reports/2026/11.csv');
