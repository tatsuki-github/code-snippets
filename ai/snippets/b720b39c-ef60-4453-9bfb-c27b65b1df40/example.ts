import { compareS3Sequencers, readS3ObjectChanges, type S3Notification } from './s3ObjectEvent';

export function run(s: { event: S3Notification; bucket: string; key: string; checkpoint: string }) {
  return readS3ObjectChanges(s.event, s.bucket).filter((change) =>
    change.key === s.key && compareS3Sequencers(change.sequencer, s.checkpoint) > 0);
}
