import { planS3Multipart, presignS3UploadPart, s3CompletionParts } from './s3Multipart';

console.log(planS3Multipart(12 * 1024 ** 2, 5 * 1024 ** 2));
console.log(s3CompletionParts(1, [{ partNumber: 1, eTag: '"opaque-tag"' }]));
