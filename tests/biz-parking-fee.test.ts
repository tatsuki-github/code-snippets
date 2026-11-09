import { describe, expect, it } from 'vitest';
import { compileBands, freeMinutesFor, parkingFee, type Tariff } from '../scripts/catalog/biz-library/parkingFee';

const T: Tariff = { bands: [{ from: '08:00', to: '22:00', unitMin: 30, price: 200 }, { from: '22:00', to: '08:00', unitMin: 60, price: 100 }], graceMin: 15, maxPer24h: 1500 };
const j = (s: string) => new Date(`${s}+09:00`);

describe('parkingFee', () => {
  it('グレース以内は無料、超えると最初から課金。途中の出庫も 1 単位', () => {
    expect(parkingFee(j('2026-11-09T10:00:00'), j('2026-11-09T10:15:00'), T).fee).toBe(0);
    expect(parkingFee(j('2026-11-09T10:00:00'), j('2026-11-09T10:15:01'), T)).toMatchObject({ stayMin: 16, fee: 200, units: 1 });
    expect(parkingFee(j('2026-11-09T10:00:00'), j('2026-11-09T11:00:00'), T).fee).toBe(400);
    expect(parkingFee(j('2026-11-09T10:00:00'), j('2026-11-09T11:00:01'), T).fee).toBe(600);
  });
  it('時間帯をまたぐと、単位が始まった時間帯の単価(21:30 開始の 30 分は昼、22:00 からは 60 分 100 円)', () => {
    expect(parkingFee(j('2026-11-09T21:00:00'), j('2026-11-09T23:30:00'), T)).toMatchObject({ fee: 200 * 2 + 100 * 2, units: 4 });
    expect(parkingFee(j('2026-11-09T21:45:00'), j('2026-11-09T22:30:00'), T).fee).toBe(200 + 100); // 21:45 開始の単位は 22:15 まで昼料金
  });
  it('入庫から 24 時間ごとの最大料金', () => {
    const r = parkingFee(j('2026-11-09T21:00:00'), j('2026-11-10T09:00:00'), T);
    expect(r).toMatchObject({ fee: 1500, capped: true });
    const two = parkingFee(j('2026-11-09T10:00:00'), j('2026-11-10T10:30:00'), T); // 24h で上限 1,500 + 残り 30 分 200
    expect(two.fee).toBe(1700);
    expect(two.windows.map((w) => w.fee)).toEqual([1500, 200]);
  });
  it('無料時間は入庫時刻から差し引く。無料時間内の出庫は 0 円。グレースより優先して判定しない', () => {
    expect(parkingFee(j('2026-11-09T10:00:00'), j('2026-11-09T14:10:00'), T, { freeMin: 180 })).toMatchObject({ fee: 600, units: 3 });
    expect(parkingFee(j('2026-11-09T10:00:00'), j('2026-11-09T12:59:00'), T, { freeMin: 180 }).fee).toBe(0);
    expect(parkingFee(j('2026-11-09T10:00:00'), j('2026-11-09T13:00:00'), T, { freeMin: 180 }).fee).toBe(0);
  });
  it('freeMinutesFor: 条件を満たす中で最も長い 1 つ', () => {
    const rules = [{ minAmount: 2000, freeMin: 120 }, { minAmount: 5000, freeMin: 180 }, { minAmount: 0, freeMin: 30 }];
    expect(freeMinutesFor(1999, rules)).toBe(30);
    expect(freeMinutesFor(2000, rules)).toBe(120);
    expect(freeMinutesFor(5400, rules)).toBe(180);
    expect(freeMinutesFor(100, [])).toBe(0);
    expect(() => freeMinutesFor(-1, rules)).toThrow(RangeError);
  });
  it('料金表の検査: 重なり・抜け・不正な時刻は例外。from === to は 24 時間', () => {
    expect(() => compileBands([{ from: '08:00', to: '22:00', unitMin: 30, price: 200 }])).toThrow(/do not cover 00:00/);
    expect(() => compileBands([...T.bands, { from: '07:00', to: '09:00', unitMin: 30, price: 1 }])).toThrow(/overlap/);
    expect(() => compileBands([{ from: '24:00', to: '08:00', unitMin: 30, price: 1 }])).toThrow(RangeError);
    expect(compileBands([{ from: '00:00', to: '00:00', unitMin: 60, price: 300 }])).toHaveLength(1440);
  });
  it('出庫が入庫より前・長すぎる滞在・不正な無料時間は例外', () => {
    expect(() => parkingFee(j('2026-11-09T10:00:00'), j('2026-11-09T09:00:00'), T)).toThrow(RangeError);
    expect(() => parkingFee(j('2026-11-01T10:00:00'), j('2026-12-09T10:00:00'), T)).toThrow(/too long/);
    expect(() => parkingFee(j('2026-11-09T10:00:00'), j('2026-11-09T11:00:00'), T, { freeMin: -1 })).toThrow(RangeError);
  });
});
