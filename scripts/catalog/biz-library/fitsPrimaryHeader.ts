import { asciiAt } from './protocolBytes';

export function inspectFitsPrimaryHeader(header: Uint8Array) {
  const blockSize = 2880;
  if (header.length < blockSize) throw new RangeError('Truncated FITS header');
  function field(index: number, keyword: string) {
    const card = asciiAt(header, index * 80, 80);
    if (card.slice(0, 8).trimEnd() !== keyword || card.slice(8, 10) !== '= ') {
      throw new SyntaxError('Missing FITS keyword ' + keyword);
    }
    return card.slice(10).split('/')[0].trim();
  }
  const integer = (value: string) => {
    if (!/^[+-]?\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new SyntaxError('Invalid FITS integer');
    return Number(value);
  };
  if (field(0, 'SIMPLE') !== 'T') throw new SyntaxError('FITS SIMPLE must be true');
  const bitpix = integer(field(1, 'BITPIX'));
  const naxis = integer(field(2, 'NAXIS'));
  if (![8, 16, 32, 64, -32, -64].includes(bitpix) || naxis < 0 || naxis > 999) throw new SyntaxError('Invalid FITS dimensions');
  const axes = Array.from({ length: naxis }, (_, i) => integer(field(i + 3, 'NAXIS' + (i + 1))));
  if (axes.some((axis) => axis < 0)) throw new SyntaxError('Invalid FITS axis length');
  for (let i = naxis + 3; (i + 1) * 80 <= header.length; i++) {
    const card = asciiAt(header, i * 80, 80);
    if (card.trimEnd() !== 'END') continue;
    const dataOffset = Math.ceil(((i + 1) * 80) / blockSize) * blockSize;
    if (dataOffset > header.length) throw new RangeError('Truncated FITS header block');
    const pixels = axes.length ? axes.reduce((n, axis) => n * BigInt(axis), 1n) : 0n;
    return { bitpix, axes, dataOffset, dataBytes: (pixels * BigInt(Math.abs(bitpix) / 8)).toString() };
  }
  throw new SyntaxError('Missing FITS END');
}
