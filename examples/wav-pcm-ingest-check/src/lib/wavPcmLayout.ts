import { asciiAt, viewOf } from './protocolBytes';

export function inspectWavPcm(bytes: Uint8Array) {
  if (bytes.length < 12 || asciiAt(bytes, 0, 4) !== 'RIFF' || asciiAt(bytes, 8, 4) !== 'WAVE') throw new SyntaxError('Invalid RIFF WAVE');
  const view = viewOf(bytes);
  if (view.getUint32(4, true) + 8 !== bytes.length) throw new SyntaxError('Invalid RIFF size');
  let format: { channels: number; rate: number; bits: number; align: number } | undefined;
  let data: { offset: number; bytes: number } | undefined;
  for (let i = 12; i < bytes.length;) {
    if (i + 8 > bytes.length) throw new SyntaxError('Truncated WAV chunk header');
    const id = asciiAt(bytes, i, 4);
    const size = view.getUint32(i + 4, true);
    const offset = i + 8;
    i = offset + size + size % 2;
    if (i > bytes.length) throw new SyntaxError('Truncated WAV chunk');
    if (id === 'data') {
      if (data || !format) throw new SyntaxError('Invalid WAV data chunk order');
      data = { offset, bytes: size };
    }
    if (id !== 'fmt ') continue;
    if (format || size < 16 || view.getUint16(offset, true) !== 1) throw new SyntaxError('Expected one PCM WAV format chunk');
    const channels = view.getUint16(offset + 2, true);
    const rate = view.getUint32(offset + 4, true);
    const align = view.getUint16(offset + 12, true);
    const bits = view.getUint16(offset + 14, true);
    if (!channels || !rate || ![8, 16, 24, 32].includes(bits) || align !== channels * bits / 8 ||
        view.getUint32(offset + 8, true) !== rate * align) throw new SyntaxError('Invalid WAV PCM layout');
    format = { channels, rate, bits, align };
  }
  if (!format || !data || data.bytes % format.align) throw new SyntaxError('Incomplete WAV PCM data');
  return { ...format, ...data, frames: data.bytes / format.align };
}
