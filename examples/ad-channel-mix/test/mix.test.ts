import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('週ごとの実績', () => {
  it('同じ週は上書き(監査ログに残る)。月曜でない週・未来の週・採用が応募超過は 422、存在しない媒体は 404', async () => {
    const w = await world(); const id = await w.channel('Indeed');
    const put = (body: object, ch = id) => w.mk.put(`/api/channels/${ch}/stats`, body);
    expect((await put({ weekStart: '2026-11-02', spend: 100_000, applications: 10 })).status).toBe(200);
    expect((await put({ weekStart: '2026-11-02', spend: 120_000, applications: 12, hires: 1 })).status).toBe(200);
    const log = w.db.prepare("SELECT old_values, new_values FROM audit_log WHERE table_name = 'weekly_stats'").get() as any;
    expect(JSON.parse(log.old_values).spend).toBe(100_000); expect(JSON.parse(log.new_values).spend).toBe(120_000);
    expect((await put({ weekStart: '2026-11-03', spend: 1, applications: 1 })).status).toBe(422);
    expect((await put({ weekStart: '2026-11-16', spend: 1, applications: 1 })).status).toBe(422);
    expect((await put({ weekStart: '2026-11-02', spend: 1, applications: 1, hires: 2 })).status).toBe(422);
    expect((await put({ weekStart: '2026-11-02', spend: 1, applications: 1 }, 999)).status).toBe(404);
  });
  it('媒体の登録は管理者だけ。同名は 409、上限が下限より小さいのは 422', async () => {
    const w = await world(); await w.channel('Indeed');
    expect((await w.mk.post('/api/channels', { name: 'x' })).status).toBe(403); expect((await w.admin.post('/api/channels', { name: 'Indeed' })).status).toBe(409);
    expect((await w.admin.post('/api/channels', { name: 'y', minBudget: 200, maxBudget: 100 })).status).toBe(422);
  });
});

describe('曲線と実績', () => {
  it('4 週分の実績から曲線を当てはめる(β ≈ 0.5)。2 週しかない媒体は fallback', async () => {
    const w = await world(); const a = await w.channel('Indeed'); const b = await w.channel('リファラル');
    await w.feed(a, [[100_000, 16], [200_000, 22], [300_000, 27], [400_000, 32]]); await w.feed(b, [[50_000, 5], [60_000, 6]]);
    const k = (await w.mk.get(`/api/channels/${a}/curve`)).body;
    expect(k.fallback).toBe(false); expect(k.beta).toBeGreaterThan(0.4); expect(k.beta).toBeLessThan(0.6); expect(k.weeks).toBe(4);
    expect((await w.mk.get(`/api/channels/${b}/curve`)).body).toMatchObject({ fallback: true, beta: 0.7, weeks: 2 });
  });
  it('直近の実績: 出稿額・応募・採用・応募 1 件あたりの費用(CPA)・採用 1 人あたりの費用', async () => {
    const w = await world(); const a = await w.channel('Indeed'); await w.channel('実績なし');
    await w.feed(a, [[100_000, 16], [200_000, 22], [300_000, 27], [400_000, 32]]);
    await w.mk.put(`/api/channels/${a}/stats`, { weekStart: '2026-11-02', spend: 100_000, applications: 10, hires: 2 });
    const r = (await w.mk.get('/api/report')).body;
    expect(r[0]).toEqual({ channelId: a, name: 'Indeed', weeks: 5, spend: 1_100_000, applications: 107, hires: 2, cpa: 10_280, costPerHire: 550_000 });
    expect(r[1]).toMatchObject({ weeks: 0, spend: 0, cpa: null, costPerHire: null });
  });
});

describe('配分の提案', () => {
  it('総予算を使い切り、実績の十分な媒体の配分は成果が大きいほうへ寄る。実績の少ない媒体は現状の平均の ±30% に抑える(警告つき)', async () => {
    const w = await world(); const a = await w.channel('Indeed'); const b = await w.channel('Wantedly'); const c = await w.channel('リファラル');
    await w.feed(a, [[100_000, 16], [200_000, 22], [300_000, 27], [400_000, 32]]); await w.feed(b, [[100_000, 9], [200_000, 13], [300_000, 15], [400_000, 18]]); await w.feed(c, [[50_000, 5], [60_000, 6]]);
    const r = (await w.mk.post('/api/plans', { weeklyBudget: 800_000 })).body;
    expect(Object.values(r.allocation).reduce((t: number, x: any) => t + x, 0)).toBe(800_000);
    expect(r.allocation['リファラル']).toBeGreaterThanOrEqual(38_500); expect(r.allocation['リファラル']).toBeLessThanOrEqual(71_500); // 平均 55,000 の ±30%
    expect(r.allocation.Indeed).toBeGreaterThan(r.allocation.Wantedly);
    expect(r.warnings).toEqual([expect.stringContaining('リファラル')]); expect(r.channels['リファラル'].fallback).toBe(true); expect(r.channels.Indeed.fallback).toBe(false);
    expect(r.upliftPct).toBeGreaterThan(0); expect(r.marginalCpa.Indeed).toBeGreaterThan(0);
    const saved = (await w.mk.get(`/api/plans/${r.id}`)).body; expect(saved.allocation).toEqual(r.allocation);
  });
  it('媒体の下限・上限は必ず守る。ガードレールの幅は指定できる。下限の合計が予算を超える・実績のある媒体がない・提案が存在しないのは拒否', async () => {
    const w = await world(); const a = await w.channel('Indeed', { minBudget: 300_000, maxBudget: 350_000 }); const b = await w.channel('Wantedly');
    await w.feed(a, [[100_000, 16], [200_000, 22], [300_000, 27], [400_000, 32]]); await w.feed(b, [[100_000, 9], [200_000, 13], [300_000, 15], [400_000, 18]]);
    const r = (await w.mk.post('/api/plans', { weeklyBudget: 800_000 })).body;
    expect(r.allocation.Indeed).toBeGreaterThanOrEqual(300_000); expect(r.allocation.Indeed).toBeLessThanOrEqual(350_000); expect(r.allocation.Indeed + r.allocation.Wantedly).toBe(800_000);
    expect((await w.mk.post('/api/plans', { weeklyBudget: 500_000 })).status).toBe(201);
    expect((await w.mk.post('/api/plans', { weeklyBudget: 200_000 })).status).toBe(422); // Indeed の下限 300,000 が予算を超える
    const empty = await world(); await empty.channel('x');
    expect((await empty.mk.post('/api/plans', { weeklyBudget: 100_000 })).status).toBe(422);
    expect((await w.mk.get('/api/plans/999')).status).toBe(404);
  });
  it('上限のため配れない予算は警告で知らせる(配分の合計は予算より少ない)', async () => {
    const w = await world(); const a = await w.channel('Indeed', { maxBudget: 200_000 }); await w.feed(a, [[100_000, 16], [150_000, 20], [200_000, 23], [180_000, 21]]);
    const r = (await w.mk.post('/api/plans', { weeklyBudget: 500_000 })).body;
    expect(r.allocation.Indeed).toBe(200_000); expect(r.warnings.join('')).toContain('300000 円を配れませんでした');
  });
});
