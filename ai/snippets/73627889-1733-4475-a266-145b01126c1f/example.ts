import { presignUrl } from './s3Presign';

// サーバー側で発行し、ブラウザには URL だけを渡す（秘密鍵は渡さない）。キーはサーバーで決める（ユーザー入力のファイル名をそのまま使わない）。
const uploadUrl = await presignUrl({
  accessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  bucket: 'my-bucket',
  key: `uploads/${crypto.randomUUID()}.png`,
  method: 'PUT',
  expiresInSec: 300,
});
console.log(uploadUrl);
// ブラウザ: await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } })
