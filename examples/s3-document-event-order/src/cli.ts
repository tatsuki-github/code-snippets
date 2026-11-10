import { readFile } from 'node:fs/promises';
import { compareS3Sequencers, readS3ObjectChanges, type S3Notification } from './lib/s3ObjectEvent';

export function run(s: { event: S3Notification; bucket: string; key: string; checkpoint: string }) {
  return readS3ObjectChanges(s.event, s.bucket).filter((change) => change.key === s.key && compareS3Sequencers(change.sequencer, s.checkpoint) > 0);
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
