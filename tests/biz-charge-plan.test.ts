import { describe, expect, it } from 'vitest';
import { buildSlots, immediateCost, planCharging, planSite, priceAt, type Tariff } from '../scripts/catalog/biz-library/chargePlan';

const jst = (s: string) => new Date(`${s}+09:00`);
const tariff: Tariff = { base: 31, bands: [{ from: '23:00', to: '07:00', yen: 18.5 }, { from: '17:00', to: '23:00', yen: 37.5 }] };
const req = { needKwh: 30, powerKw: 6, plugAt: jst('2026-11-09T18:00:00'), readyBy: jst('2026-11-10T07:00:00') };
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('priceAt / buildSlots', () => {
  it('日本時間の時刻で単価が決まる。日付をまたぐ帯(23:00〜07:00)。境の時刻は from を含み to を含まない', () => {
    expect([priceAt(tariff, jst('2026-11-09T22:59:00')), priceAt(tariff, jst('2026-11-09T23:00:00')), priceAt(tariff, jst('2026-11-10T06:59:00')), priceAt(tariff, jst('2026-11-10T07:00:00')), priceAt(tariff, jst('2026-11-09T12:00:00'))]).toEqual([37.5, 18.5, 18.5, 31, 31]);
    expect(priceAt(tariff, jst('2026-11-09T18:00:00').getTime())).toBe(37.5); // ミリ秒でも可
  });
  it('スロットは境界にそろえ、差し込み・出発が境界でなければ内側へ丸める', () => {
    const s = buildSlots(jst('2026-11-09T18:10:00'), jst('2026-11-09T19:50:00'), tariff);
    expect(s).toHaveLength(2); // 18:10 → 18:30 に切り上げ、19:50 → 19:30 に切り捨て: 18:30〜19:00・19:00〜19:30
    expect(new Date(s[0]!.start).toISOString()).toBe('2026-11-09T09:30:00.000Z');
    expect(buildSlots(jst('2026-11-09T18:00:00'), jst('2026-11-09T18:20:00'), tariff)).toEqual([]);
  });
  it('不正な料金表・スロット幅は例外', () => {
    expect(() => priceAt({ base: 1, bands: [{ from: '25:00', to: '07:00', yen: 1 }] }, 0)).toThrow(/invalid time/);
    expect(() => buildSlots(0, 1e9, { base: -1, bands: [] })).toThrow();
    expect(() => buildSlots(0, 1e9, { base: 1, bands: [{ from: '01:00', to: '01:00', yen: 1 }] })).toThrow(/empty/);
    expect(() => buildSlots(0, 1e9, tariff, 7)).toThrow(/slotMin/);
    expect(() => buildSlots(0, 1e12, tariff)).toThrow(/長すぎ/);
  });
});

describe('planCharging', () => {
  it('夜間(18.5 円)に寄せる: 電池 30 kWh ÷ 効率 0.9 = 33.333 kWh を 6 kW で 12 スロット(23:00〜05:00 の 11 スロット + 端数)', () => {
    const p = planCharging(req, tariff);
    expect(p.gridKwh).toBe(33.333); expect(p.shortfallKwh).toBe(0);
    expect(p.slots).toHaveLength(12);
    expect(new Date(p.slots[0]!.start).toISOString()).toBe('2026-11-09T14:00:00.000Z'); // 23:00 JST
    expect(p.slots.slice(0, 11).every((s) => s.kwh === 3 && s.yen === 18.5)).toBe(true);
    expect(p.slots[11]!.kwh).toBe(0.333);
    expect(p.cost).toBe(616.67); // 33.3333 × 18.5
    const imm = immediateCost(req, tariff);
    expect(imm.cost).toBe(1186.67); // 18:00〜23:00 の 10 スロット 30 kWh × 37.5 + 23:00 台の 3.333 kWh × 18.5
    expect(Math.round((imm.cost - p.cost) * 100) / 100).toBe(570);
  });
  it('出発までに間に合わない分は shortfallKwh(電池への kWh)。同じ単価なら早いスロットから', () => {
    const p = planCharging({ ...req, plugAt: jst('2026-11-10T05:00:00') }, tariff); // 05:00〜07:00 の 4 スロット × 3 kWh = 12 kWh 分しか買えない
    expect(p.gridKwh).toBe(12); expect(p.shortfallKwh).toBe(Math.round((30 - 12 * 0.9) * 1000) / 1000);
    const flat = planCharging({ needKwh: 9, powerKw: 6, plugAt: jst('2026-11-09T09:00:00'), readyBy: jst('2026-11-09T12:00:00'), efficiency: 1 }, { base: 30, bands: [] });
    expect(flat.slots.map((s) => new Date(s.start).toISOString().slice(11, 16))).toEqual(['00:00', '00:30', '01:00']);
  });
  it('必要量 0 は空の計画。効率や出力が不正なら例外。スロット幅を変えられる(15 分)', () => {
    expect(planCharging({ ...req, needKwh: 0 }, tariff)).toEqual({ slots: [], gridKwh: 0, cost: 0, shortfallKwh: 0 });
    expect(() => planCharging({ ...req, efficiency: 0 }, tariff)).toThrow();
    expect(() => planCharging({ ...req, powerKw: 0 }, tariff)).toThrow();
    expect(() => planCharging({ ...req, readyBy: req.plugAt }, tariff)).toThrow(/after/);
    expect(() => planCharging({ ...req, needKwh: -1 }, tariff)).toThrow();
    const p15 = planCharging(req, tariff, { slotMin: 15 });
    expect(p15.cost).toBe(616.67); expect(p15.slots[0]!.kwh).toBe(1.5);
  });
});

describe('planSite', () => {
  it('拠点の上限 8 kW に収まる(2 台が同じ夜間に集中しない)。各台に必要量が入る。先に出発する台が安く入る', () => {
    const r = planSite([{ id: 'B', ...req }, { id: 'A', ...req }], tariff, { siteKw: 8 });
    expect(r.peakKw).toBeLessThanOrEqual(8);
    expect(r.plans.A!.cost).toBe(616.67); // 同じ出発なら id 順で A が先に最安のスロットを取る
    expect(r.plans.B!.cost).toBeGreaterThan(r.plans.A!.cost);
    for (const id of ['A', 'B']) expect(r.plans[id]!.gridKwh).toBe(33.333);
    // スロットごとの合計が上限以内
    const per = new Map<number, number>();
    for (const p of Object.values(r.plans)) for (const s of p.slots) per.set(s.start, (per.get(s.start) ?? 0) + s.kwh);
    expect(Math.max(...per.values())).toBeLessThanOrEqual(4 + 1e-9); // 8 kW × 0.5 h
    expect(sum([...per.values()])).toBeCloseTo(66.667, 2);
  });
  it('出発の早い台を先に割り当てる。上限が小さくて入りきらなければ shortfall。重複 id・不正な上限は例外', () => {
    const early = { id: 'E', needKwh: 16.2, powerKw: 6, plugAt: jst('2026-11-09T23:00:00'), readyBy: jst('2026-11-10T02:00:00') };
    const late = { id: 'L', ...req };
    const r = planSite([late, early], tariff, { siteKw: 6 });
    expect(r.plans.E!.shortfallKwh).toBe(0); // 電池 16.2 kWh ÷ 0.9 = 18 kWh。3 時間 × 6 kW = 18 kWh でちょうど入る
    expect(r.peakKw).toBe(6);
    const tight = planSite([{ id: 'X', needKwh: 30, powerKw: 6, plugAt: jst('2026-11-10T05:00:00'), readyBy: jst('2026-11-10T07:00:00') }], tariff, { siteKw: 3 });
    expect(tight.plans.X!.shortfallKwh).toBeGreaterThan(0);
    expect(() => planSite([late, late], tariff, { siteKw: 6 })).toThrow(/duplicate/);
    expect(() => planSite([], tariff, { siteKw: 0 })).toThrow();
    expect(planSite([], tariff, { siteKw: 6 })).toEqual({ plans: {}, peakKw: 0 });
  });
});
