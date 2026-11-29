import { describe, expect, it } from 'vitest';
import { readModbusHoldingResponse } from './modbusRtuHolding';

// テスト側で独立に CRC-16/MODBUS を計算して、応答フレームを組み立てる
function crc16(bytes: number[]) {
  let crc = 0xffff;
  for (const b of bytes) { crc ^= b; for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1; }
  return crc;
}
const frame = (body: number[]) => { const c = crc16(body); return [...body, c & 0xff, c >> 8].map((b) => b.toString(16).padStart(2, '0')).join(''); };

describe('modbusRtuHolding', () => {
  it('保持レジスタの読み出し応答（関数 3）から、16 ビット値（ビッグエンディアン）の一覧を返す', () => {
    expect(readModbusHoldingResponse(frame([1, 3, 4, 0x00, 0x01, 0x12, 0x34]), 1, 2)).toEqual({ kind: 'registers', values: [1, 0x1234] });
  });
  it('例外応答（関数 0x83）は、例外コードを返す', () => {
    expect(readModbusHoldingResponse(frame([1, 0x83, 2]), 1, 2)).toEqual({ kind: 'exception', code: 2 });
  });
  it('CRC の不一致（1 ビットの化け）・別の機器のアドレスは拒否する', () => {
    const good = frame([1, 3, 2, 0, 5]);
    const bad = good.slice(0, 6) + '1' + good.slice(7);
    expect(() => readModbusHoldingResponse(bad, 1, 1)).toThrow('Invalid Modbus address or CRC');
    expect(() => readModbusHoldingResponse(good, 2, 1)).toThrow('Invalid Modbus address or CRC');
  });
  it('要求したレジスタ数と応答の長さが合わない・別の関数コードは拒否する', () => {
    expect(() => readModbusHoldingResponse(frame([1, 3, 2, 0, 5]), 1, 2)).toThrow('Invalid Modbus register payload');
    expect(() => readModbusHoldingResponse(frame([1, 4, 2, 0, 5]), 1, 1)).toThrow('Invalid Modbus register payload');
    expect(() => readModbusHoldingResponse(frame([1, 3, 4, 0, 5]), 1, 1)).toThrow('Invalid Modbus register payload');
  });
  it('短すぎる・16 進でないフレーム、要求の範囲外（アドレス 1〜247、レジスタ 1〜125）は拒否する', () => {
    expect(() => readModbusHoldingResponse('0103', 1, 1)).toThrow(SyntaxError);
    expect(() => readModbusHoldingResponse('zz', 1, 1)).toThrow(SyntaxError);
    for (const [a, r] of [[0, 1], [248, 1], [1, 0], [1, 126], [1.5, 1]]) expect(() => readModbusHoldingResponse(frame([1, 3, 2, 0, 5]), a!, r!), `${a},${r}`).toThrow(RangeError);
  });
});
