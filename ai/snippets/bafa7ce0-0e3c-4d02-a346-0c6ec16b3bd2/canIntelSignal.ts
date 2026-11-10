import { bytesFromHex } from './protocolBytes';

type Signal = { startBit: number; length: number; signed?: boolean; factor?: number; offset?: number };

export function decodeCanIntelSignal(hex: string, signal: Signal) {
  const frame = bytesFromHex(hex, 64);
  const { startBit, length, signed, factor = 1, offset = 0 } = signal;
  if (!Number.isInteger(startBit) || startBit < 0 || !Number.isInteger(length) || length < 1 || length > 64 ||
      startBit + length > frame.length * 8 || !Number.isFinite(factor) || !Number.isFinite(offset)) throw new RangeError('Invalid CAN signal layout');
  let packed = 0n;
  for (const [i, byte] of frame.entries()) packed |= BigInt(byte) << BigInt(i * 8);
  const range = 1n << BigInt(length);
  let raw = (packed >> BigInt(startBit)) & (range - 1n);
  if (signed && raw >= range / 2n) raw -= range;
  const numeric = Number(raw);
  const scaled = numeric * factor + offset;
  return { raw: raw.toString(), physical: Number.isSafeInteger(numeric) && Number.isFinite(scaled) ? scaled : null };
}
