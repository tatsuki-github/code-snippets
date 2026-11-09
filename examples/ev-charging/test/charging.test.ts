import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('計画', () => {
  it('夜間(18.5 円)に寄せる: 費用 616.67 円。すぐ充電すると 1,186.67 円で、節約 570 円', async () => {
    const w = await world();
    const c = await w.charger(); const id = await w.session(c);
    const r = (await w.run()).body;
    expect(r.items[0]).toMatchObject({ gridKwh: 33.333, cost: 616.67, immediateCost: 1186.67, saving: 570, shortfallKwh: 0, status: 'planned' });
    expect(r.totals).toEqual({ cost: 616.67, saving: 570 });
    const s = (await w.op.get(`/api/sessions/${id}`)).body;
    expect(s).toMatchObject({ status: 'planned', plugAt: '2026-11-09T18:00+09:00', readyBy: '2026-11-10T07:00+09:00' });
    expect(s.slots).toHaveLength(12);
    expect(s.slots[0]).toEqual({ start: '2026-11-09T23:00+09:00', end: '2026-11-09T23:30+09:00', kwh: 3, yen: 18.5 });
    expect(s.slots[11]).toMatchObject({ start: '2026-11-10T04:30+09:00', kwh: 0.333 });
  });
  it('何度実行しても同じ結果(計画の行が増えない)。料金表を変えて再実行すると計画が変わる', async () => {
    const w = await world();
    const c = await w.charger(); const id = await w.session(c);
    const a = (await w.run()).body; const b = (await w.run()).body;
    expect(b).toEqual(a);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM plan_slots WHERE session_id = ?').get(id) as any).n).toBe(12);
    // 夜間も昼も同じ単価にすると、早い時間(差し込み直後)から充電する
    expect((await w.admin.put('/api/settings', { siteKw: 20, tariff: { base: 30, bands: [] } })).status).toBe(200);
    const flat = (await w.run()).body;
    expect(flat.items[0].cost).toBe(1000); // 33.3333 × 30
    expect((await w.op.get(`/api/sessions/${id}`)).body.slots[0].start).toBe('2026-11-09T18:00+09:00');
  });
  it('拠点の上限 8 kW に収まる。同じ出発なら番号の若い予約が安いスロットを先に取る', async () => {
    const w = await world();
    const c1 = await w.charger('C1'); const c2 = await w.charger('C2');
    await w.admin.put('/api/settings', { siteKw: 8, tariff: { base: 31, bands: [{ from: '23:00', to: '07:00', yen: 18.5 }, { from: '17:00', to: '23:00', yen: 37.5 }] } });
    const a = await w.session(c1); const b = await w.session(c2, { vehicle: 'アリア' });
    const r = (await w.run()).body;
    expect(r.peakKw).toBeLessThanOrEqual(8);
    const [ia, ib] = [r.items.find((x: any) => x.sessionId === a), r.items.find((x: any) => x.sessionId === b)];
    expect(ia.cost).toBe(616.67); expect(ib.cost).toBeGreaterThan(ia.cost);
    expect(ia.shortfallKwh + ib.shortfallKwh).toBe(0);
    expect(r.totals.saving).toBeGreaterThan(0);
  });
  it('出発までに間に合わない予約は requested のまま shortfall を返す(完了にできない)', async () => {
    const w = await world();
    const c = await w.charger(); const id = await w.session(c, { plugAt: '2026-11-10T05:00:00+09:00' });
    const r = (await w.run()).body;
    expect(r.items[0]).toMatchObject({ status: 'requested', shortfallKwh: 19.2 }); // 4 スロット × 3 kWh = 12 kWh(電池へは 10.8)。30 − 10.8
    expect((await w.op.post(`/api/sessions/${id}/complete`, { gridKwh: 12 })).status).toBe(409);
  });
});

describe('完了と請求', () => {
  it('実際に使った電力量を計画のスロットの比で配分して請求(円未満は四捨五入)', async () => {
    const w = await world();
    const c = await w.charger(); const a = await w.session(c); await w.run();
    expect((await w.op.post(`/api/sessions/${a}/complete`, { gridKwh: 30 })).body.billedYen).toBe(555); // 計画 33.333 kWh の 90%: 616.66 × 0.9
    expect((await w.op.post(`/api/sessions/${a}/complete`, { gridKwh: 30 })).status).toBe(409);
    const c2 = await w.charger('C2'); const b = await w.session(c2, { plugAt: '2026-11-09T18:00:00+09:00' }); await w.run();
    expect((await w.op.post(`/api/sessions/${b}/complete`, { gridKwh: 33.333 })).body.billedYen).toBe(617); // 616.66 → 617
    const c3 = await w.charger('C3'); const x = await w.session(c3); await w.run();
    expect((await w.op.post(`/api/sessions/${x}/complete`, { gridKwh: 100 })).status).toBe(422); // 計画の 1.5 倍を超える
  });
});

describe('予約と権限', () => {
  it('入力の誤り: 重なる予約・出発が差し込み以前・24 時間超・過去の出発・大きすぎる量・存在しない充電器', async () => {
    const w = await world();
    const c = await w.charger(); await w.session(c);
    const post = (extra: object) => w.op.post('/api/sessions', { chargerId: c, vehicle: 'x', needKwh: 10, plugAt: '2026-11-09T18:00:00+09:00', readyBy: '2026-11-10T07:00:00+09:00', ...extra });
    expect((await post({})).status).toBe(409);
    expect((await post({ plugAt: '2026-11-10T07:00:00+09:00', readyBy: '2026-11-10T07:00:00+09:00' })).status).toBe(422);
    expect((await post({ plugAt: '2026-11-10T07:00:00+09:00', readyBy: '2026-11-11T08:00:00+09:00' })).status).toBe(422);
    expect((await post({ plugAt: '2026-11-09T10:00:00+09:00', readyBy: '2026-11-09T15:00:00+09:00' })).status).toBe(422); // 16:00 の時点で過去
    expect((await post({ plugAt: '2026-11-10T07:00:00+09:00', readyBy: '2026-11-10T20:00:00+09:00', needKwh: 201 })).status).toBe(422);
    expect((await post({ chargerId: 999 })).status).toBe(404);
    expect((await post({ plugAt: '2026-11-10T07:00:00+09:00', readyBy: '2026-11-10T20:00:00+09:00' })).status).toBe(201); // 朝 7:00 で前の予約の出発と接する
    expect((await post({ plugAt: '2026-11-10', readyBy: '2026-11-11' })).status).toBe(422);
  });
  it('取り消すと計画から外れる。設定・充電器・計画の実行は管理者だけ。料金表の誤りは 422', async () => {
    const w = await world();
    const c = await w.charger(); const id = await w.session(c); await w.run();
    expect((await w.op.delete(`/api/sessions/${id}`)).body.status).toBe('cancelled');
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM plan_slots').get() as any).n).toBe(0);
    expect((await w.op.delete(`/api/sessions/${id}`)).status).toBe(409);
    expect((await w.op.put('/api/settings', { siteKw: 10, tariff: { base: 30, bands: [] } })).status).toBe(403);
    expect((await w.op.post('/api/chargers', { name: 'x', maxKw: 6 })).status).toBe(403);
    expect((await w.op.post('/api/plans/run', { from: '2026-11-10T00:00:00+09:00', to: '2026-11-10T23:00:00+09:00' })).status).toBe(403);
    expect((await w.admin.put('/api/settings', { siteKw: 10, tariff: { base: 30, bands: [{ from: '01:00', to: '01:00', yen: 5 }] } })).status).toBe(422);
    expect((await w.admin.post('/api/plans/run', { from: '2026-11-11T00:00:00+09:00', to: '2026-11-10T00:00:00+09:00' })).status).toBe(422);
    expect((await w.admin.post('/api/chargers', { name: 'C1', maxKw: 6 })).status).toBe(409);
    expect((w.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE table_name = 'charge_sessions'").get() as any).n).toBeGreaterThan(0);
  });
});
