import { asciiAt, viewOf } from './protocolBytes';

export function indexMp4Boxes(bytes: Uint8Array, maxBoxes = 100_000) {
  if (!Number.isSafeInteger(maxBoxes) || maxBoxes < 1) throw new RangeError('Invalid ISO BMFF box limit');
  if (!bytes.length) throw new SyntaxError('Empty ISO BMFF file');
  const view = viewOf(bytes);
  const boxes: { type: string; offset: number; size: number }[] = [];
  for (let offset = 0; offset < bytes.length;) {
    if (boxes.length >= maxBoxes) throw new RangeError('ISO BMFF box limit exceeded');
    if (offset + 8 > bytes.length) throw new SyntaxError('Truncated ISO BMFF box');
    const type = asciiAt(bytes, offset + 4, 4);
    if (!/^[\x20-\x7e]{4}$/.test(type)) throw new SyntaxError('Invalid ISO BMFF box type');
    const size32 = view.getUint32(offset);
    let header = 8;
    let size = BigInt(size32 || bytes.length - offset);
    if (size32 === 1) {
      header = 16;
      if (offset + header > bytes.length) throw new SyntaxError('Truncated extended ISO BMFF size');
      size = view.getBigUint64(offset + 8);
    }
    if (type === 'uuid') header += 16;
    if (size < BigInt(header) || size > BigInt(bytes.length - offset)) throw new SyntaxError('Invalid ISO BMFF box size');
    boxes.push({ type, offset, size: Number(size) });
    offset += Number(size);
  }
  const moov = boxes.findIndex((box) => box.type === 'moov');
  const mdat = boxes.findIndex((box) => box.type === 'mdat');
  return { boxes, fastStart: moov < 0 || mdat < 0 ? null : moov < mdat };
}
