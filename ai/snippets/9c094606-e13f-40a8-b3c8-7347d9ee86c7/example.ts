import { planS3Multipart, presignS3UploadPart, s3CompletionParts } from './s3Multipart';

// 1) 12 MiB のファイルを 5 MiB ずつに分ける（再開しても同じ番号・範囲になる）
const parts = planS3Multipart(12 * 1024 ** 2, 5 * 1024 ** 2);
console.log(parts);

// 2) サーバー側で CreateMultipartUpload 済みの UploadId に対し、パートごとの PUT 用 URL を署名してブラウザへ渡す
const credentials = { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!, region: 'ap-northeast-1', bucket: 'uploads', key: 'videos/movie.mp4' };
const urls = await Promise.all(parts.map((p) => presignS3UploadPart(credentials, 'example-upload-id', p.partNumber)));
console.log(urls.length, 'URLs');

// 3) ブラウザから返った ETag が全パート揃ったら、CompleteMultipartUpload の本文を作る（欠けていれば例外）
console.log(s3CompletionParts(parts.length, parts.map((p) => ({ partNumber: p.partNumber, eTag: `"etag-${p.partNumber}"` }))));
