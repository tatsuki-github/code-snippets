import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('配信の判断', () => {
  it('同じリクエスト ID は同じ判断を返し、二重に消化しない', async () => {
    const w = await world('2026-11-09T12:00:00');
    const c = await w.campaign();
    const a = await w.bid(c, 'r-1');
    const b = await w.bid(c, 'r-1');
    expect(a.body.duplicate).toBe(false);
    expect(b.body).toEqual({ serve: a.body.serve, reason: a.body.reason, duplicate: true });
    expect((await w.op.get(`/api/campaigns/${c}/pacing`)).body.spent).toBe(a.body.serve ? 10 : 0);
  });
  it('日予算を超えない: 予算ぎりぎりの配信は断り(budget)、消化は日予算を超えない', async () => {
    const w = await world('2026-11-09T23:59:00');
    const c = await w.campaign({ dailyBudget: 100 });
    let served = 0;
    for (let i = 0; i < 40; i++) if ((await w.bid(c, `r-${i}`, 10)).body.serve) served++;
    expect(served).toBeLessThanOrEqual(10);
    expect((await w.op.get(`/api/campaigns/${c}/pacing`)).body.spent).toBe(served * 10);
    expect((await w.op.get(`/api/campaigns/${c}/pacing`)).body.spent).toBeLessThanOrEqual(100);
    // 100 円を使い切ったあとは必ず budget で断る
    for (let i = 0; i < 60; i++) await w.bid(c, `s-${i}`, 10);
    const last = await w.bid(c, 'last', 10);
    if ((await w.op.get(`/api/campaigns/${c}/pacing`)).body.spent === 100) expect(last.body).toMatchObject({ serve: false, reason: 'budget' });
  });
  it('朝の早い時間は期待が小さいので絞る。1 日を通して消化は曲線にそう(シミュレーション)', async () => {
    const w = await world('2026-11-09T00:00:00');
    const weights = Array.from({ length: 24 }, (_, h) => (h >= 19 && h <= 22 ? 5 : 1));
    const c = await w.campaign({ dailyBudget: 4000, hourWeights: weights });
    let max = 0; let n = 0;
    for (let h = 0; h < 24; h++) {
      w.clock.set(`2026-11-09T${String(h).padStart(2, '0')}:30:00`);
      for (let k = 0; k < 400; k++) await w.bid(c, `r-${h}-${k}`, 10); // 1 時間に 400 リクエスト(4000 円分)が来ても
      const p = (await w.op.get(`/api/campaigns/${c}/pacing`)).body;
      max = Math.max(max, p.spent - p.expected);
      n++;
    }
    const end = (await w.op.get(`/api/campaigns/${c}/pacing`)).body;
    expect(n).toBe(24);
    expect(end.spent).toBeLessThanOrEqual(4000);
    expect(end.spent).toBeGreaterThan(3000); // 取りこぼしすぎない
    expect(max).toBeLessThanOrEqual(40); // 期待を先行するのは日予算の 1% (40 円)まで。需要が予算の 10 倍あっても朝に使い切らない
  });
  it('期間外・停止中は配信しない(inactive)', async () => {
    const w = await world('2026-11-09T12:00:00');
    const c = await w.campaign({ startOn: '2026-11-10', endOn: '2026-11-12' });
    expect((await w.bid(c, 'r-1')).body).toMatchObject({ serve: false, reason: 'inactive' });
    expect((await w.op.get(`/api/campaigns/${c}/pacing`)).body.active).toBe(false);
  });
});

describe('期間予算と戻し', () => {
  it('期間全体の予算は、昨日までの消化を引いて残り日数で均等に(1 日は平均の 1.25 倍まで)', async () => {
    const w = await world('2026-11-09T23:59:00');
    const c = await w.campaign({ dailyBudget: undefined, totalBudget: 3000, startOn: '2026-11-09', endOn: '2026-11-11' });
    expect((await w.op.get(`/api/campaigns/${c}/pacing`)).body.budget).toBe(1000); // 3000 ÷ 3 日
    for (let i = 0; i < 200; i++) await w.bid(c, `a-${i}`, 10);
    const spent1 = (await w.op.get(`/api/campaigns/${c}/pacing`)).body.spent;
    expect(spent1).toBeLessThanOrEqual(1000);
    w.clock.set('2026-11-10T23:59:00');
    const day2 = (await w.op.get(`/api/campaigns/${c}/pacing`)).body.budget;
    expect(day2).toBe(Math.min(Math.floor((3000 - spent1) / 2), 1250));
  });
  it('無効トラフィックの戻し: 配信した 1 件を 1 回だけ消化から引く', async () => {
    const w = await world('2026-11-09T23:59:00');
    const c = await w.campaign({ dailyBudget: 1000 });
    const ids: string[] = [];
    for (let i = 0; i < 20; i++) if ((await w.bid(c, `r-${i}`, 10)).body.serve) ids.push(`r-${i}`);
    const before = (await w.op.get(`/api/campaigns/${c}/pacing`)).body.spent;
    expect((await w.op.post(`/api/campaigns/${c}/refund`, { requestId: ids[0] })).body).toEqual({ refunded: 10 });
    expect((await w.op.post(`/api/campaigns/${c}/refund`, { requestId: ids[0] })).status).toBe(409);
    expect((await w.op.post(`/api/campaigns/${c}/refund`, { requestId: 'nope' })).status).toBe(404);
    expect((await w.op.get(`/api/campaigns/${c}/pacing`)).body.spent).toBe(before - 10);
  });
  it('dailyBudget と totalBudget の両方・どちらも無しは 422。重みが 24 個でなければ 422', async () => {
    const w = await world();
    const post = (o: Record<string, unknown>) => w.op.post('/api/campaigns', { name: 'x', startOn: '2026-11-01', endOn: '2026-11-30', ...o });
    expect((await post({ dailyBudget: 1, totalBudget: 1 })).status).toBe(422);
    expect((await post({})).status).toBe(422);
    expect((await post({ dailyBudget: 1, hourWeights: [1, 2] })).status).toBe(422);
    expect((await post({ dailyBudget: 1, endOn: '2026-10-01' })).status).toBe(422);
  });
});
