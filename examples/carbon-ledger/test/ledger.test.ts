import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('排出量の計算', () => {
  it('軽油(温対法の算定式)・都市ガス・電気(ロケーション/マーケット基準)・出張。控える排出量と、使った係数の出典', async () => {
    const w = await world(); await w.factors();
    const d = await w.act({ code: 'diesel', amount: 200, unit: 'L', category: '社用車' });
    expect(d.status).toBe(201); expect(d.body.kg).toBeCloseTo(517, 0); expect(d.body.factor).toEqual({ code: 'diesel', validFrom: '2026-01', source: '環境省 2026 年度' });
    expect((await w.act({ code: 'city_gas', amount: 100, unit: 'm3', category: '空調' })).body.kg).toBeCloseTo(223.4, 0);
    const e = await w.act({ code: 'electricity', scope: 2, amount: 10_000, unit: 'kWh', certificateKwh: 2000 });
    expect(e.body).toMatchObject({ kg: 4370, marketKg: 2400 });
    expect((await w.act({ code: 'train', scope: 3, category: '出張', amount: 1200, unit: 'km' })).body.kg).toBe(22.2);
  });
  it('単位を換算(電気を MWh で入力)。種類の違う単位(電気を kg)・購入電力を Scope 2 以外にするのは 422', async () => {
    const w = await world(); await w.factors();
    expect((await w.act({ code: 'electricity', scope: 2, amount: 10, unit: 'MWh' })).body.kg).toBe(4370);
    expect((await w.act({ code: 'electricity', scope: 2, period: '2026-05', amount: 10, unit: 'kg' })).status).toBe(422);
    expect((await w.act({ code: 'electricity', scope: 1, period: '2026-06', amount: 10, unit: 'kWh' })).status).toBe(422);
    expect((await w.act({ code: 'electricity', scope: 2, period: '2026-07', amount: 10, unit: 'kWh', certificateKwh: 11 })).status).toBe(422);
  });
  it('係数はその月に有効なもの(改定前の月は旧係数、改定後は新係数)。有効な係数がない月は 422', async () => {
    const w = await world(); await w.factors();
    await w.admin.post('/api/factors', { code: 'electricity', unit: 'kWh', kgPerUnit: 0.42, validFrom: '2026-10', source: '2026 年度 改定' });
    expect((await w.act({ code: 'electricity', scope: 2, period: '2026-09', amount: 1000, unit: 'kWh' })).body.kg).toBe(437);
    expect((await w.act({ code: 'electricity', scope: 2, period: '2026-10', amount: 1000, unit: 'kWh' })).body.kg).toBe(420);
    expect((await w.act({ code: 'electricity', scope: 2, period: '2025-12', amount: 1000, unit: 'kWh' })).status).toBe(422);
    expect((await w.act({ code: 'unknown', period: '2026-04', amount: 1, unit: 'kg' })).status).toBe(422);
  });
  it('登録の検証: 同じ拠点・月・活動は 409、先の月・不正な月・存在しない拠点・権限', async () => {
    const w = await world(); await w.factors();
    expect((await w.act({ code: 'diesel', amount: 1, unit: 'L' })).status).toBe(201); expect((await w.act({ code: 'diesel', amount: 2, unit: 'L' })).status).toBe(409);
    expect((await w.act({ code: 'diesel', period: '2026-12', amount: 1, unit: 'L' })).status).toBe(422); expect((await w.act({ code: 'diesel', period: '2026-4', amount: 1, unit: 'L' })).status).toBe(422);
    expect((await w.act({ code: 'diesel', siteId: 999, amount: 1, unit: 'L' })).status).toBe(404);
    expect((await w.st.post('/api/factors', { code: 'x', unit: 'kg', kgPerUnit: 1, validFrom: '2026-01', source: 's' })).status).toBe(403);
    expect((await w.admin.post('/api/factors', { code: 'x', unit: 'kg', validFrom: '2026-01', source: 's' })).status).toBe(422); // 係数がない
    expect((await w.admin.post('/api/factors', { code: 'x', unit: 'kg', kgPerUnit: 1, heatGJPerUnit: 1, carbonTPerGJ: 1, validFrom: '2026-01', source: 's' })).status).toBe(422); // 両方は不可
  });
});

describe('年度の報告', () => {
  it('スコープ別・月別・Scope 2 の二つの基準・原単位。当年は先月まで入力の漏れを報告', async () => {
    const w = await world(); await w.factors();
    for (const p of ['2026-01', '2026-02', '2026-04']) await w.act({ code: 'electricity', scope: 2, period: p, amount: 10_000, unit: 'kWh', certificateKwh: 2000 });
    await w.act({ code: 'diesel', period: '2026-01', amount: 200, unit: 'L', category: '社用車' });
    await w.admin.put('/api/years/2026/metrics', { revenueYen: 500_000_000, floorAreaM2: 1000 });
    const r = (await w.st.get('/api/reports/2026')).body;
    expect(r.byScope.map((x: any) => [x.key, x.kg])).toEqual([['Scope 1', 516.993], ['Scope 2', 13_110]]);
    expect(r.scope2).toEqual({ locationKg: 13_110, marketKg: 7200 });
    expect(r.totalKg).toBeCloseTo(13_627, 0); expect(r.intensity.perM2).toBeCloseTo(13.627, 2); expect(r.intensity.perRevenueMillionYen).toBeCloseTo(27.2539, 1);
    // 当年(2026)は先月(10 月)まで: 電気は 1・2・4 月だけ、軽油は 1 月だけ入力されている
    expect(r.missing['Scope 2 / 1:electricity']).toEqual(['2026-03', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10']);
    expect(r.missing['Scope 1 / 1:diesel']).toHaveLength(9);
    expect(r.byMonth.map((x: any) => x.key)).toEqual(['2026-01', '2026-02', '2026-04']);
  });
  it('削減目標: 基準年 100,000 kg・2030 年度に 42% 削減に対し、2026 年度の進み具合(目標なしなら null)', async () => {
    const w = await world(); await w.factors();
    expect((await w.st.get('/api/reports/2026')).body.target).toBeNull();
    await w.admin.put('/api/target', { baseYear: 2013, baseKg: 100_000, targetYear: 2030, reductionPct: 42 });
    await w.act({ code: 'electricity', scope: 2, amount: 100_000, unit: 'kWh' }); // 43,700 kg
    expect((await w.st.get('/api/reports/2026')).body.target).toEqual({ reductionPct: 56.3, requiredPct: 32.1, onTrack: true, gapPct: 24.2 });
    expect((await w.admin.put('/api/target', { baseYear: 2030, baseKg: 1, targetYear: 2020, reductionPct: 10 })).status).toBe(422);
  });
  it('年度を締めると登録できない。締めた年度の数字は係数を改定しても変わらない。当年は締められない・権限', async () => {
    const w = await world('2027-02-01T10:00:00'); await w.factors();
    await w.act({ code: 'electricity', scope: 2, period: '2026-12', amount: 1000, unit: 'kWh' });
    expect((await w.st.post('/api/years/2026/lock', {})).status).toBe(403); expect((await w.admin.post('/api/years/2027/lock', {})).status).toBe(422);
    expect((await w.admin.post('/api/years/2026/lock', {})).status).toBe(201); expect((await w.admin.post('/api/years/2026/lock', {})).status).toBe(409);
    expect((await w.act({ code: 'diesel', period: '2026-11', amount: 1, unit: 'L' })).status).toBe(409);
    await w.admin.post('/api/factors', { code: 'electricity', unit: 'kWh', kgPerUnit: 0.9, validFrom: '2026-12', source: '改定' });
    const r = (await w.st.get('/api/reports/2026')).body; expect(r.locked).toBe(true); expect(r.totalKg).toBe(437);
    expect(() => w.db.prepare('DELETE FROM year_locks').run()).toThrow(/cannot be deleted/);
    expect((await w.st.get('/api/reports/2026/csv')).body).toContain('Scope 2 / electricity,437,1');
  });
});
