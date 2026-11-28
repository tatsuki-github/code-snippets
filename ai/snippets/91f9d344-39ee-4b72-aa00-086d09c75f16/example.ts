import { Storage } from '@google-cloud/storage';
import { createSignedUrl, deleteObject, downloadObject, GcsPreconditionError, iterateObjects, listObjects, uploadObject } from './gcpCloudStorage';

// ADC で認証する（Cloud Run はアタッチしたサービスアカウント、ローカルは gcloud auth application-default login）。
const storage = new Storage({ projectId: process.env.GOOGLE_CLOUD_PROJECT });
const bucket = storage.bucket(process.env.GCS_BUCKET ?? 'my-app-uploads');

// 上書き禁止で作成（同名があれば GcsPreconditionError）
try {
  const { generation } = await uploadObject(bucket, 'reports/2026-11.json', JSON.stringify({ ok: true }), { contentType: 'application/json', resumable: false });
  console.log('作成しました', generation);
} catch (e) {
  if (e instanceof GcsPreconditionError) console.log('既に存在します');
  else throw e;
}

const body = await downloadObject(bucket, 'reports/2026-11.json');
console.log(body ? body.toString('utf8') : '見つかりません');

// 1 ページずつ（API の応答に nextPageToken を返す場合）
const page = await listObjects(bucket, { prefix: 'reports/', pageSize: 50 });
console.log(page.items.map((x) => x.name), page.nextPageToken);

// 全件たどる
for await (const obj of iterateObjects(bucket, 'reports/')) console.log(obj.name, obj.size);

// ブラウザから直接 PUT させる署名付き URL（Content-Type を固定。15 分）
const { url } = await createSignedUrl(bucket, 'uploads/avatar.png', { action: 'write', contentType: 'image/png', expiresInSeconds: 900 });
console.log('PUT 先', url.split('?')[0]); // 署名部分はログに出さない

await deleteObject(bucket, 'reports/2026-11.json');
