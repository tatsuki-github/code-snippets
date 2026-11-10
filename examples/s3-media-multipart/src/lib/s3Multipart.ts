import { presignUrl, type PresignOptions } from './s3Presign';

const MIB = 1024 ** 2;
const MIN_PART = 5 * MIB;
const MAX_PART = 5 * 1024 * MIB;
const MAX_PARTS = 10_000;
export type S3Part = { partNumber: number; start: number; endExclusive: number };
export type S3UploadedPart = { partNumber: number; eTag: string };

/** 大容量オブジェクトを、再開時にも同じ番号になる連続したバイト範囲に分ける。 */
export function planS3Multipart(bytes: number, preferredPartBytes = 16 * MIB): S3Part[] {
  if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes > MAX_PART * MAX_PARTS) throw new RangeError('invalid S3 object size');
  if (!Number.isSafeInteger(preferredPartBytes) || preferredPartBytes < MIN_PART || preferredPartBytes > MAX_PART) {
    throw new RangeError('preferred part size must be 5 MiB to 5 GiB');
  }
  const size = Math.max(preferredPartBytes, Math.ceil(bytes / MAX_PARTS));
  return Array.from({ length: Math.ceil(bytes / size) }, (_, i) => ({
    partNumber: i + 1, start: i * size, endExclusive: Math.min(bytes, (i + 1) * size),
  }));
}

/** サーバー側で作成済みの UploadId に対して、対象パートだけを PUT できる URL を署名する。 */
export function presignS3UploadPart(o: Omit<PresignOptions, 'method' | 'query'>, uploadId: string, partNumber: number): Promise<string> {
  if (typeof uploadId !== 'string' || !uploadId || /[\u0000-\u001f\u007f]/.test(uploadId)) throw new TypeError('invalid S3 upload ID');
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > MAX_PARTS) throw new RangeError('invalid S3 part number');
  return presignUrl({ ...o, method: 'PUT', query: { uploadId, partNumber: String(partNumber) } });
}

/** 全パートの ETag が揃ったときだけ、番号順の CompleteMultipartUpload 用リストを返す。 */
export function s3CompletionParts(partCount: number, uploaded: readonly S3UploadedPart[]): { PartNumber: number; ETag: string }[] {
  if (!Number.isInteger(partCount) || partCount < 1 || partCount > MAX_PARTS || !Array.isArray(uploaded)) {
    throw new TypeError('invalid S3 part count or upload results');
  }
  const tags = new Map<number, string>();
  for (const part of uploaded) {
    if (!Number.isInteger(part?.partNumber) || part.partNumber < 1 || part.partNumber > partCount
      || tags.has(part.partNumber) || typeof part.eTag !== 'string' || !part.eTag.trim() || /[\u0000-\u001f\u007f]/.test(part.eTag)) {
      throw new TypeError('invalid or duplicate S3 part result');
    }
    tags.set(part.partNumber, part.eTag);
  }
  return Array.from({ length: partCount }, (_, i) => {
    const number = i + 1;
    const tag = tags.get(number);
    if (tag === undefined) throw new Error(`missing S3 part ${number}`);
    return { PartNumber: number, ETag: tag };
  });
}
