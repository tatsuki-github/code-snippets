import { inspectLas12Header } from './las12Header';

export function run(s: { count: number; fileSize: number }) {
  const header = new Uint8Array(227);
  header.set(new TextEncoder().encode('LASF'));
  const view = new DataView(header.buffer);
  view.setUint8(24, 1);
  view.setUint8(25, 2);
  view.setUint16(94, 227, true);
  view.setUint32(96, 227, true);
  view.setUint16(105, 20, true);
  view.setUint32(107, s.count, true);
  [131, 139, 147].forEach((p) => view.setFloat64(p, 0.01, true));
  [179, 195, 211].forEach((p, i) => view.setFloat64(p, i + 10, true));
  return inspectLas12Header(header, s.fileSize);
}
