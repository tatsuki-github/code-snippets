export type S3Notification = {
  Records: { eventVersion: string; eventSource: string; eventName: string;
    s3: { bucket: { name: string }; object: { key: string; sequencer: string } } }[];
};

function sequence(value: string) {
  if (typeof value !== 'string' || !/^[a-f0-9]+$/i.test(value)) throw new TypeError('Invalid S3 sequencer');
  return value.toLowerCase().replace(/^0+(?=.)/, '');
}

export function compareS3Sequencers(a: string, b: string): -1 | 0 | 1 {
  const left = sequence(a);
  const right = sequence(b);
  if (left === right) return 0;
  if (left.length !== right.length) return left.length < right.length ? -1 : 1;
  return left < right ? -1 : 1;
}

export function readS3ObjectChanges(event: S3Notification, allowedBucket: string) {
  return event.Records.flatMap((record) => {
    if (record.eventSource !== 'aws:s3' || record.s3?.bucket?.name !== allowedBucket ||
        !/^(?:ObjectCreated|ObjectRemoved):/.test(record.eventName)) return [];
    if (!/^2\.(?:[1-9]\d*)$/.test(record.eventVersion)) throw new TypeError('Unsupported S3 event version');
    const { key, sequencer } = record.s3.object;
    if (typeof key !== 'string' || !key) throw new TypeError('Invalid S3 object key');
    return [{
      bucket: allowedBucket,
      key: decodeURIComponent(key.replace(/\+/g, ' ')),
      kind: record.eventName.startsWith('ObjectCreated:') ? 'upsert' : 'remove',
      sequencer: sequence(sequencer),
    }];
  });
}
