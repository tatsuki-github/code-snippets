import { describe, expect, it } from 'vitest';
import { activityEmission, convertUnit, coverage, fuelEmissionKg, intensity, rollup, scope2, targetProgress } from '../scripts/catalog/biz-library/emissions';

describe('convertUnit / activityEmission', () => {
  it('エネルギー・体積・質量の単位を換算(大文字小文字は問わない)。種類の違う換算は例外', () => {
    expect(convertUnit(1.5, 'MWh', 'kWh')).toBe(1500); expect(convertUnit(36, 'GJ', 'kWh')).toBeCloseTo(10_000, 6); expect(convertUnit(2, 'kL', 'L')).toBe(2000); expect(convertUnit(3, 'm3', 'kL')).toBe(3);
    expect(convertUnit(2500, 'kg', 't')).toBe(2.5); expect(convertUnit(5, 'KWH', 'kwh')).toBe(5);
    expect(() => convertUnit(1, 'kWh', 'L')).toThrow(/cannot convert/); expect(() => convertUnit(NaN, 'kg', 't')).toThrow();
  });
  it('活動量 × 係数。単位が違えば換算してから。負・NaN は例外', () => {
    expect(activityEmission(10_000, 'kWh', { unit: 'kWh', kgPerUnit: 0.437 })).toBe(4370);
    expect(activityEmission(1.5, 'MWh', { unit: 'kWh', kgPerUnit: 0.437 })).toBe(655.5);
    expect(activityEmission(0, 'L', { unit: 'L', kgPerUnit: 2.58 })).toBe(0);
    expect(() => activityEmission(-1, 'L', { unit: 'L', kgPerUnit: 2.58 })).toThrow(); expect(() => activityEmission(1, 'L', { unit: 'L', kgPerUnit: NaN })).toThrow();
    expect(() => activityEmission(1, 'kg', { unit: 'L', kgPerUnit: 1 })).toThrow();
  });
});
describe('fuelEmissionKg(温対法の算定式)', () => {
  it('軽油 200 L: 200 × 0.0377 GJ/L × 0.0187 tC/GJ × 44/12 = 0.517 t = 517 kg。都市ガス 100 m3: 223.4 kg', () => {
    expect(fuelEmissionKg(200, { heatGJPerUnit: 0.0377, carbonTPerGJ: 0.0187 })).toBeCloseTo(517.0, 0);
    expect(fuelEmissionKg(100, { heatGJPerUnit: 0.0448, carbonTPerGJ: 0.0136 })).toBeCloseTo(223.4, 0);
    expect(fuelEmissionKg(0, { heatGJPerUnit: 1, carbonTPerGJ: 1 })).toBe(0);
    expect(() => fuelEmissionKg(1, { heatGJPerUnit: -1, carbonTPerGJ: 1 })).toThrow(/heatGJPerUnit/);
  });
});
describe('scope2', () => {
  it('ロケーション基準とマーケット基準。証書の分はマーケット基準でゼロ。係数の指定がなければロケーションと同じ', () => {
    expect(scope2({ kWh: 10_000, locationKgPerKWh: 0.437, marketKgPerKWh: 0.3, certificateKWh: 2_000 })).toEqual({ locationKg: 4370, marketKg: 2400, marketRemainingKWh: 8000 });
    expect(scope2({ kWh: 10_000, locationKgPerKWh: 0.437 })).toEqual({ locationKg: 4370, marketKg: 4370, marketRemainingKWh: 10_000 });
    expect(scope2({ kWh: 1000, locationKgPerKWh: 0.4, certificateKWh: 1000 }).marketKg).toBe(0);
    expect(() => scope2({ kWh: 1000, locationKgPerKWh: 0.4, certificateKWh: 1001 })).toThrow(); expect(() => scope2({ kWh: -1, locationKgPerKWh: 0.4 })).toThrow();
  });
});
describe('rollup / intensity / targetProgress / coverage', () => {
  const es = [{ period: '2026-04', scope: 1 as const, category: '軽油', kg: 517 }, { period: '2026-04', scope: 2 as const, kg: 4370 }, { period: '2026-05', scope: 2 as const, kg: 4000 }, { period: '2027-01', scope: 3 as const, category: '出張', kg: 113 }];
  it('スコープ・カテゴリ・月・年ごとに集計(割合つき)', () => {
    expect(rollup(es, 'scope').map((x) => [x.key, x.kg, x.share])).toEqual([['Scope 1', 517, 0.0574], ['Scope 2', 8370, 0.93], ['Scope 3', 113, 0.0126]]) // 合計 9,000 kg);
    expect(rollup(es, 'category').map((x) => x.key)).toEqual(['Scope 2', 'Scope 1 / 軽油', 'Scope 3 / 出張']); // 多い順
    expect(rollup(es, 'month').map((x) => x.key)).toEqual(['2026-04', '2026-05', '2027-01']); expect(rollup(es, 'year').map((x) => [x.key, x.kg])).toEqual([['2026', 8887], ['2027', 113]]);
    expect(rollup([], 'scope')).toEqual([]);
    expect(() => rollup([{ period: '2026-13', scope: 1, kg: 1 }], 'scope')).toThrow(/invalid period/); expect(() => rollup([{ period: '2026-01', scope: 4 as never, kg: 1 }], 'scope')).toThrow();
  });
  it('原単位(分母が 0 以下なら null)', () => { expect(intensity(8887, 120)).toBe(74.0583); expect(intensity(10, 0)).toBeNull(); expect(() => intensity(-1, 1)).toThrow(); });
  it('削減目標: 2013 年度比 42% 削減(2030 年度)に対し、2026 年度に 15% 削減 → 道筋(42×13/17=32.1%)より遅れ', () => {
    expect(targetProgress({ baseKg: 100_000, currentKg: 85_000, targetReductionPct: 42, baseYear: 2013, targetYear: 2030, currentYear: 2026 })).toEqual({ reductionPct: 15, requiredPct: 32.1, onTrack: false, gapPct: -17.1 });
    expect(targetProgress({ baseKg: 100, currentKg: 50, targetReductionPct: 42, baseYear: 2013, targetYear: 2030, currentYear: 2026 }).onTrack).toBe(true);
    expect(targetProgress({ baseKg: 100, currentKg: 100, targetReductionPct: 50, baseYear: 2020, targetYear: 2030, currentYear: 2020 })).toMatchObject({ requiredPct: 0, onTrack: true });
    expect(targetProgress({ baseKg: 100, currentKg: 120, targetReductionPct: 50, baseYear: 2020, targetYear: 2030, currentYear: 2035 }).requiredPct).toBe(50); // 目標年を過ぎたら目標そのもの
    expect(() => targetProgress({ baseKg: 0, currentKg: 1, targetReductionPct: 10, baseYear: 2020, targetYear: 2030, currentYear: 2025 })).toThrow();
    expect(() => targetProgress({ baseKg: 1, currentKg: 1, targetReductionPct: 10, baseYear: 2030, targetYear: 2020, currentYear: 2025 })).toThrow();
  });
  it('入力の漏れ: スコープ(と活動)ごとにデータが無い月', () => {
    const p = ['2026-04', '2026-05', '2026-06'];
    expect(coverage([{ period: '2026-04', scope: 2, kg: 1 }, { period: '2026-06', scope: 2, kg: 1 }, { period: '2026-04', scope: 1, kg: 1 }, { period: '2026-05', scope: 1, kg: 1 }, { period: '2026-06', scope: 1, kg: 1 }], p)).toEqual({ 'Scope 2': ['2026-05'] });
    expect(coverage([], p)).toEqual({});
    expect(coverage([{ period: '2026-04', scope: 3, kg: 1, activity: '出張' }], p)).toEqual({ 'Scope 3 / 出張': ['2026-05', '2026-06'] });
  });
});
