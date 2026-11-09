import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('積載計画', () => {
  it('小さな荷物は軽 1 台。運賃 = (基本運賃 + 距離の段階料金) × (1 + 燃料サーチャージ 8%)', async () => {
    const w = await world('2026-11-09T10:00:00');
    const s = await w.ship([{ id: 'a', weight: 100, volume: 500 }, { id: 'b', weight: 200, volume: 900 }], { distanceKm: 100 });
    const p = await w.op.post('/api/plans', { shipmentIds: [s.id] });
    expect(p.status).toBe(201);
    // 距離 100km: 50km × 40 + 50km × 30 = 3500。(8000 + 3500) × 1.08 = 12420
    expect(p.body.loads).toMatchObject([{ vehicle: 'kei', weight: 300, volume: 1400, freight: 12420 }]);
    expect(p.body).toMatchObject({ total: 12420, status: 'draft', number: 'PL-202611-0001' });
  });
  it('重量や容積が大きければ車両を分ける・大きくする。荷物は 1 つの便にだけ入る', async () => {
    const w = await world('2026-11-09T10:00:00');
    const s = await w.ship([{ id: 'a', weight: 1500, volume: 9000 }, { id: 'b', weight: 1200, volume: 8000 }, { id: 'c', weight: 300, volume: 1500 }]);
    const p = (await w.op.post('/api/plans', { shipmentIds: [s.id] })).body;
    const ids = p.loads.flatMap((l: any) => l.items.map((i: any) => i.itemId)).sort();
    expect(ids).toEqual(['a', 'b', 'c']);
    expect(p.loads.every((l: any) => l.weight <= (l.vehicle === '4t' ? 4000 : l.vehicle === '2t' ? 2000 : 350))).toBe(true);
    expect(p.loads.length).toBeLessThanOrEqual(2);
  });
  it('食品と洗剤は同じ車両に積まない', async () => {
    const w = await world('2026-11-09T10:00:00');
    const s = await w.ship([{ id: 'food', weight: 50, volume: 200, group: '食品', noMixWith: ['洗剤'] }, { id: 'soap', weight: 50, volume: 200, group: '洗剤' }]);
    const p = (await w.op.post('/api/plans', { shipmentIds: [s.id] })).body;
    expect(p.loads).toHaveLength(2);
  });
  it('別の届け先の出荷は同じ車両に混ぜない。載らない荷物があれば計画を作らず 422(理由つき)', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.ship([{ id: 'a', weight: 10, volume: 10 }], { consignee: 'A 倉庫' });
    const b = await w.ship([{ id: 'b', weight: 10, volume: 10 }], { consignee: 'B 倉庫' });
    expect((await w.op.post('/api/plans', { shipmentIds: [a.id, b.id] })).body.loads).toHaveLength(2);
    const big = await w.ship([{ id: 'x', weight: 9000, volume: 10 }, { id: 'y', weight: 10, volume: 40000 }]);
    const r = await w.op.post('/api/plans', { shipmentIds: [big.id] });
    expect(r.status).toBe(422);
    expect(r.body.error.details.unplaced.map((u: any) => [u.id, u.reason]).sort()).toEqual([['x', 'too_heavy'], ['y', 'too_large']]);
    expect((w.db.prepare("SELECT status FROM shipments WHERE id = ?").get(big.id) as any).status).toBe('open');
  });
});

describe('計画の確定と取り消し', () => {
  it('計画に入れた出荷は別の計画に入れられない。取り消すと戻せる。配送日が違う出荷は同じ計画にできない', async () => {
    const w = await world('2026-11-09T10:00:00');
    const s = await w.ship([{ id: 'a', weight: 10, volume: 10 }]);
    const p = (await w.op.post('/api/plans', { shipmentIds: [s.id] })).body;
    expect((await w.op.post('/api/plans', { shipmentIds: [s.id] })).status).toBe(409);
    expect((await w.op.post(`/api/plans/${p.id}/cancel`)).body.status).toBe('cancelled');
    expect((await w.op.post('/api/plans', { shipmentIds: [s.id] })).status).toBe(201);
    const t = await w.ship([{ id: 'a', weight: 10, volume: 10 }], { deliverOn: '2026-11-13' });
    const u = await w.ship([{ id: 'a', weight: 10, volume: 10 }], { deliverOn: '2026-11-14' });
    expect((await w.op.post('/api/plans', { shipmentIds: [t.id, u.id] })).status).toBe(422);
    expect((await w.op.post('/api/plans', { shipmentIds: [t.id, t.id] })).status).toBe(422);
  });
  it('確定は 1 回だけ。確定した計画も取り消せる。配送日を過ぎたら確定できない。CSV', async () => {
    const w = await world('2026-11-09T10:00:00');
    const s = await w.ship([{ id: 'a', weight: 10, volume: 10 }]);
    const p = (await w.op.post('/api/plans', { shipmentIds: [s.id] })).body;
    expect((await w.op.get(`/api/plans/${p.id}/loads.csv`)).body).toContain('1,kei,10,10,');
    w.clock.set('2026-11-13T09:00:00');
    expect((await w.op.post(`/api/plans/${p.id}/confirm`)).status).toBe(422);
    w.clock.set('2026-11-10T09:00:00');
    expect((await w.op.post(`/api/plans/${p.id}/confirm`)).body.status).toBe('confirmed');
    expect((await w.op.post(`/api/plans/${p.id}/confirm`)).status).toBe(409);
    expect((await w.op.post(`/api/plans/${p.id}/cancel`)).body.status).toBe('cancelled');
    expect((await w.op.post(`/api/plans/${p.id}/cancel`)).status).toBe(409);
  });
});
