import { bytesFromHex } from './protocolBytes';

export function planIntelHexSegments(text: string) {
  if (text.length > 4_194_304) throw new RangeError('Intel HEX input limit exceeded');
  let upper = 0;
  let eof = false;
  const segments: { address: number; length: number; hex: string }[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    if (eof || !line.startsWith(':')) throw new SyntaxError('Unexpected Intel HEX line');
    const bytes = bytesFromHex(line.slice(1), 260);
    const [count, hi, lo, type] = bytes;
    if (bytes.length < 5 || bytes.length !== count + 5 || bytes.reduce((n, b) => n + b, 0) % 256 !== 0) {
      throw new SyntaxError('Invalid Intel HEX length or checksum');
    }
    const offset = hi * 256 + lo;
    if (type === 4 && offset === 0 && count === 2) upper = (bytes[4] * 256 + bytes[5]) * 65536;
    else if (type === 1 && offset === 0 && count === 0) eof = true;
    else if (type === 0 && count > 0 && offset + count <= 65536) {
      segments.push({ address: upper + offset, length: count, hex: line.slice(9, -2).toLowerCase() });
    } else throw new SyntaxError('Unsupported Intel HEX record');
  }
  if (!eof) throw new SyntaxError('Missing Intel HEX EOF');
  segments.sort((a, b) => a.address - b.address);
  for (let i = 1; i < segments.length; i++) {
    const prev = segments[i - 1];
    if (segments[i].address < prev.address + prev.length) throw new SyntaxError('Overlapping Intel HEX records');
  }
  return segments;
}
