import { liveVersion, timeline, validateSchedule, type Version } from './contentVersions';

const vs: Version[] = [
  { id: 'v1', number: 1, status: 'approved', publishAt: '2026-11-01T00:00:00+09:00' },
  { id: 'v2', number: 2, status: 'approved', publishAt: '2026-11-15T00:00:00+09:00' }, // 11/15 から v2
  { id: 'v3', number: 3, status: 'submitted', publishAt: '2026-11-20T00:00:00+09:00' }, // 承認待ち
];
console.log(liveVersion(vs, '2026-11-14T23:59:59+09:00')?.id, liveVersion(vs, '2026-11-15T00:00:00+09:00')?.id); // v1 v2
console.log(timeline(vs)); // v1: 11/1〜11/15、v2: 11/15〜(未定)
console.log(validateSchedule(vs, '2026-11-21T00:00:00+09:00').map((i) => i.code)); // ['publish_without_approval']
