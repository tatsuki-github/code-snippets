import { bytesFromHex, viewOf } from './protocolBytes';

function crc16(frame: Uint8Array) {
  let crc = 0xffff;
  for (const byte of frame) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc & 1) ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc;
}

export function readModbusHoldingResponse(hex: string, address: number, registers: number) {
  if (!Number.isInteger(address) || address < 1 || address > 247 || !Number.isInteger(registers) || registers < 1 || registers > 125) {
    throw new RangeError('Invalid Modbus request metadata');
  }
  const frame = bytesFromHex(hex, 256);
  const view = viewOf(frame);
  if (frame.length < 5 || frame[0] !== address || crc16(frame.subarray(0, -2)) !== view.getUint16(frame.length - 2, true)) {
    throw new SyntaxError('Invalid Modbus address or CRC');
  }
  if (frame[1] === 0x83 && frame.length === 5) return { kind: 'exception', code: frame[2] } as const;
  if (frame[1] !== 3 || frame[2] !== registers * 2 || frame.length !== 5 + registers * 2) {
    throw new SyntaxError('Invalid Modbus register payload');
  }
  return { kind: 'registers', values: Array.from({ length: registers }, (_, i) => view.getUint16(3 + i * 2)) } as const;
}
