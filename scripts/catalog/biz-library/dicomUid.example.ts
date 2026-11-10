import { normalizeDicomUid, dicomUidFromUuid } from './dicomUid';

export function run(s: { raw: string; uuid: string }) {
  return { existing: normalizeDicomUid(s.raw), derived: dicomUidFromUuid(s.uuid) };
}
