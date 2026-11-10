import { readModbusHoldingResponse } from './modbusRtuHolding';

export function run(s: { hex: string; address: number; count: number }) {
  return readModbusHoldingResponse(s.hex, s.address, s.count);
}
