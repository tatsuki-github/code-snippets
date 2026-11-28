// 使用例: Lambda / ECS などの IAM ロールで動かす（キーは書かない）。必要な権限: s3:PutObject / GetObject / ListBucket / DeleteObject。
import { S3ObjectExistsError, S3Storage, createS3Client } from './awsS3Storage';

const storage = new S3Storage(createS3Client(), process.env.BUCKET_NAME ?? 'my-app-bucket');

// 作成のみ（同じキーがあれば失敗させる）
try {
  await storage.put('reports/2026-11.json', JSON.stringify({ total: 42 }), { contentType: 'application/json', overwrite: false });
} catch (e) {
  if (!(e instanceof S3ObjectExistsError)) throw e;
  console.log('既に作成済みなのでスキップ');
}

const report = await storage.get('reports/2026-11.json');
console.log(report ? JSON.parse(report.body.toString('utf8')) : '無し');

for await (const obj of storage.list('reports/')) console.log(obj.key, obj.size);

// ブラウザへ渡す URL（15 分）。PUT は同じ Content-Type で送ってもらう。
const downloadUrl = await storage.presignGet('reports/2026-11.json', 900, { downloadName: '11月レポート.json' });
const uploadUrl = await storage.presignPut('uploads/avatar.png', 'image/png', 300);
console.log(downloadUrl, uploadUrl);

await storage.delete('reports/2026-11.json');
