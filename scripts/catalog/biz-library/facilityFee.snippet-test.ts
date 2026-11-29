import { describe, expect, it } from 'vitest';
import { FeeError, facilityFee } from './facilityFee';

const bands = [
  { from: '09:00', to: '12:00', unitMin: 60, unitPrice: 500 },
  { from: '12:00', to: '17:00', unitMin: 60, unitPrice: 600 },
  { from: '17:00', to: '22:00', unitMin: 60, unitPrice: 800 },
];

describe('facilityFee', () => {
  it('1 つの時間帯: 09:00〜11:00 は 2 単位 × 500 = 1,000', () => {
    expect(facilityFee({ bands, start: '09:00', end: '11:00' })).toMatchObject({ base: 1000, total: 1000 });
  });
  it('時間帯をまたぐ: 10:30〜13:00 は 午前 90 分 → 2 単位 1,000、午後 60 分 → 1 単位 600 で 1,600（時間帯ごとに切り上げ）', () => {
    const r = facilityFee({ bands, start: '10:30', end: '13:00' });
    expect(r.lines).toEqual([{ band: '09:00-12:00', minutes: 90, units: 2, amount: 1000 }, { band: '12:00-17:00', minutes: 60, units: 1, amount: 600 }]);
    expect(r.total).toBe(1600);
  });
  it('単位に満たない分は切り上げ（10 分でも 1 単位）', () => {
    expect(facilityFee({ bands, start: '09:00', end: '09:10' }).total).toBe(500);
    expect(facilityFee({ bands, start: '09:00', end: '10:01' }).total).toBe(1000);
  });
  it('区分の掛け率と休日加算: 1,600 × 2 × 1.2 = 3,840。10 円単位の切り上げ', () => {
    const o = { bands, start: '10:30', end: '13:00', category: { name: '市外・営利', multiplier: 2 }, holiday: true, holidayMultiplier: 1.2 };
    expect(facilityFee(o).total).toBe(3840);
    expect(facilityFee({ ...o, category: { name: '減免', multiplier: 0.55 }, roundTo: 10 }).total).toBe(1060); // 1,600 × 0.55 × 1.2 = 1,056 → 10 円単位で 1,060
    expect(facilityFee({ bands, start: '09:00', end: '10:00', category: { name: '免除', multiplier: 0 } }).total).toBe(0);
  });
  it('1 日の上限（掛け率の前に適用）', () => {
    const r = facilityFee({ bands, start: '09:00', end: '22:00', dailyCap: 5000, category: { name: '市外', multiplier: 1.5 } });
    expect(r.base).toBe(5000); // 3×500 + 5×600 + 5×800 = 8,500 → 上限
    expect(r.capped).toBe(true);
    expect(r.total).toBe(7500);
  });
  it('料金表にない時間（利用できない時間）・不正な時刻・重なる時間帯は例外', () => {
    expect(() => facilityFee({ bands, start: '07:00', end: '10:00' })).toThrow(FeeError);
    expect(() => facilityFee({ bands, start: '21:00', end: '23:00' })).toThrow(FeeError);
    expect(() => facilityFee({ bands, start: '10:00', end: '10:00' })).toThrow(FeeError);
    expect(() => facilityFee({ bands, start: '25:00', end: '26:00' })).toThrow(FeeError);
    expect(() => facilityFee({ bands: [bands[0]!, { from: '11:00', to: '13:00', unitMin: 60, unitPrice: 1 }], start: '09:00', end: '10:00' })).toThrow(FeeError);
  });
  it('24:00 を終了にできる（夜間の貸し切り）', () => {
    const night = [{ from: '18:00', to: '24:00', unitMin: 30, unitPrice: 400 }];
    expect(facilityFee({ bands: night, start: '23:00', end: '24:00' }).total).toBe(800);
  });
});
