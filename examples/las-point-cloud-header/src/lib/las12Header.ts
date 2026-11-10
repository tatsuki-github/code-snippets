import { asciiAt, viewOf } from './protocolBytes';

export function inspectLas12Header(header: Uint8Array, fileSize: number) {
  if (header.length < 227 || !Number.isSafeInteger(fileSize) || fileSize < header.length) throw new RangeError('Truncated LAS file');
  const view = viewOf(header);
  if (asciiAt(header, 0, 4) !== 'LASF' || view.getUint8(24) !== 1 || view.getUint8(25) !== 2) throw new SyntaxError('Expected LAS 1.2');
  const headerSize = view.getUint16(94, true);
  const dataOffset = view.getUint32(96, true);
  const format = view.getUint8(104);
  const recordSize = view.getUint16(105, true);
  const points = view.getUint32(107, true);
  const minimum = [20, 28, 26, 34][format];
  if (!minimum || recordSize < minimum || headerSize < 227 || dataOffset < headerSize) throw new SyntaxError('Invalid LAS point layout');
  const dataEnd = dataOffset + recordSize * points;
  if (dataEnd > fileSize) throw new RangeError('LAS point data is truncated');
  const scale = [131, 139, 147].map((offset) => view.getFloat64(offset, true));
  const max = [179, 195, 211].map((offset) => view.getFloat64(offset, true));
  const min = [187, 203, 219].map((offset) => view.getFloat64(offset, true));
  if (scale.some((value) => !Number.isFinite(value) || value <= 0) ||
      min.some((value, i) => !Number.isFinite(value) || !Number.isFinite(max[i]) || value > max[i])) throw new SyntaxError('Invalid LAS coordinates');
  return { points, dataOffset, dataEnd, format, scale, min, max };
}
