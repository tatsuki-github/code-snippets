import { describe, expect, it } from 'vitest';
import { decodeNmeaGga } from './nmeaGgaFix';

const withChecksum = (body: string) => {
  let c = 0;
  for (const ch of body) c ^= ch.charCodeAt(0);
  return `$${body}*${c.toString(16).toUpperCase().padStart(2, '0')}`;
};
const SAMPLE = '$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47';

describe('decodeNmeaGga', () => {
  it('標準の例文（検査値 47）: 北緯 48°07.038′・東経 11°31.000′・高度 545.4 m', () => {
    const r = decodeNmeaGga(SAMPLE);
    expect(r).toMatchObject({ utc: '123519', quality: 1, satellites: 8 });
    expect(r.position!.lat).toBeCloseTo(48 + 7.038 / 60, 9);
    expect(r.position!.lon).toBeCloseTo(11 + 31 / 60, 9);
    expect(r.position!.altitudeMeters).toBe(545.4);
  });
  it('南緯・西経は負、改行つきでも読める、GN など他のトーカーも可', () => {
    const r = decodeNmeaGga(withChecksum('GNGGA,000000.00,3351.000,S,15112.000,W,2,12,0.5,-12.3,M,0,M,,') + '\r\n');
    expect(r.position!.lat).toBeCloseTo(-(33 + 51 / 60), 9);
    expect(r.position!.lon).toBeCloseTo(-(151 + 12 / 60), 9);
    expect(r.position!.altitudeMeters).toBe(-12.3);
  });
  it('測位できていない（品質 0）なら位置は null（座標が空でもよい）', () => {
    expect(decodeNmeaGga(withChecksum('GPGGA,123519,,,,,0,00,,,M,,M,,'))).toEqual({ utc: '123519', quality: 0, satellites: 0, position: null });
  });
  it('検査値の不一致・形式の誤りは SyntaxError', () => {
    expect(() => decodeNmeaGga(SAMPLE.replace('*47', '*48'))).toThrow(SyntaxError);
    expect(() => decodeNmeaGga(SAMPLE.replace('$GPGGA', 'GPGGA'))).toThrow(SyntaxError);
    expect(() => decodeNmeaGga(SAMPLE.replace('*47', ''))).toThrow(SyntaxError);
    expect(() => decodeNmeaGga(withChecksum('GPRMC,123519,A,4807.038,N,01131.000,E,022.4,084.4,230394,003.1,W'))).toThrow(SyntaxError);
  });
  it('座標の範囲外（分が 60 以上・緯度 90 超・東経 180 ちょうどの分あり）は SyntaxError', () => {
    expect(() => decodeNmeaGga(withChecksum('GPGGA,123519,4860.000,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,'))).toThrow(SyntaxError);
    expect(() => decodeNmeaGga(withChecksum('GPGGA,123519,9100.000,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,'))).toThrow(SyntaxError);
    expect(() => decodeNmeaGga(withChecksum('GPGGA,123519,4807.038,N,18001.000,E,1,08,0.9,545.4,M,46.9,M,,'))).toThrow(SyntaxError);
    expect(() => decodeNmeaGga(withChecksum('GPGGA,123519,4807.038,X,01131.000,E,1,08,0.9,545.4,M,46.9,M,,'))).toThrow(SyntaxError);
  });
  it('時刻・高度・単位の誤りは SyntaxError', () => {
    expect(() => decodeNmeaGga(withChecksum('GPGGA,256100,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,'))).toThrow(SyntaxError);
    expect(() => decodeNmeaGga(withChecksum('GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,abc,M,46.9,M,,'))).toThrow(SyntaxError);
    expect(() => decodeNmeaGga(withChecksum('GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,F,46.9,M,,'))).toThrow(SyntaxError);
  });
});
