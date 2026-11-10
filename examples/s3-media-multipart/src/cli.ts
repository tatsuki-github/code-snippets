import { readFile } from 'node:fs/promises';
import { planS3Multipart, presignS3UploadPart, s3CompletionParts } from './lib/s3Multipart';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const parts = planS3Multipart(input.fileBytes, input.preferredPartBytes);
  const url = new URL(await presignS3UploadPart({
    accessKeyId: 'fixture-access-key', secretAccessKey: 'fixture-secret-key', region: 'us-east-1',
    bucket: 'examplebucket', key: 'video/demo.mp4', now: new Date('2026-11-10T00:00:00Z'),
  }, input.uploadId, input.signPart));
  return {
    parts,
    signedPart: {
      host: url.host, path: url.pathname, number: url.searchParams.get('partNumber'),
      uploadId: url.searchParams.get('uploadId'), signed: /^[a-f0-9]{64}$/.test(url.searchParams.get('X-Amz-Signature') ?? ''),
    },
    completion: s3CompletionParts(parts.length, input.uploaded),
  };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
