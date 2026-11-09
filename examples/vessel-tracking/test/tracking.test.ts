import { describe, expect, it } from 'vitest';
import { pos, world } from './helpers';

/** 港(東 5 km・半径 1 km)へ向かい、入って停泊し、出ていく 80 分の航跡 */
const voyage = [pos(0, 0), pos(10, 3000), pos(20, 4300), pos(30, 4900), pos(40, 5000), pos(50, 5000), pos(60, 5000), pos(70, 6150), pos(80, 7500)];

describe('位置の登録', () => {
  it('一括で登録。同じ時刻の再送は重複として数え、増えない。未来の時刻は拒否。1 000 件を超えると 422', async () => {
    const w = await world(); const id = await w.vessel();
    expect((await w.send(id, voyage)).body).toEqual({ inserted: 9, duplicates: 0, rejected: [] });
    expect((await w.send(id, voyage.slice(0, 3))).body).toEqual({ inserted: 0, duplicates: 3, rejected: [] });
    expect((await w.send(id, [pos(120, 0)])).body.rejected).toEqual([{ index: 0, reason: '時刻が未来です' }]);
    expect((await w.an.post(`/api/vessels/${id}/positions`, { positions: Array.from({ length: 1001 }, (_, i) => pos(i, 0)) })).status).toBe(422);
    expect((await w.an.post(`/api/vessels/${id}/positions`, { positions: [{ t: pos(0, 0).t, lat: 91, lon: 0 }] })).status).toBe(422);
    expect((await w.send(999, voyage)).status).toBe(404);
  });
  it('船・ゾーンの登録は管理者だけ。MMSI は 9 桁で重複不可', async () => {
    const w = await world(); await w.vessel();
    expect((await w.an.post('/api/vessels', { name: 'x', mmsi: '431000002' })).status).toBe(403);
    expect((await w.admin.post('/api/vessels', { name: 'x', mmsi: '431000001' })).status).toBe(409);
    expect((await w.admin.post('/api/vessels', { name: 'x', mmsi: '12345' })).status).toBe(422);
    expect((await w.an.post('/api/zones', { name: 'x', lat: 0, lon: 0, radiusM: 10 })).status).toBe(403);
  });
});

describe('軌跡と入出港', () => {
  it('GPS の跳びを除き、航行 → 停止 → 航行 に区切る', async () => {
    const w = await world(); const id = await w.vessel();
    await w.send(id, [...voyage, pos(45, 0, 1_000_000)]); // 45 分に 1,000 km 北へ跳んだ誤りの点
    const r = (await w.an.get(`/api/vessels/${id}/track?from=2026-11-09T00:00:00Z&to=2026-11-09T02:00:00Z`)).body;
    expect(r.points).toBe(9); expect(r.dropped).toEqual([{ at: '2026-11-09T00:45:00.000Z', reason: 'speed_jump' }]);
    expect(r.segments.map((s: any) => [s.kind, s.minutes])).toEqual([['moving', 30], ['stopped', 30], ['moving', 20]]);
  });
  it('港への入出域: 入域(半径 1 km 以内)から、域内にいた最後の点までが滞在。出域半径(1.2 km)の内側の揺れは滞在のまま', async () => {
    const w = await world(); const id = await w.vessel(); await w.port(); await w.send(id, voyage);
    const v = (await w.an.get(`/api/vessels/${id}/visits?from=2026-11-09T00:00:00Z&to=2026-11-09T02:00:00Z`)).body;
    expect(v).toEqual([{ zone: '港', enteredAt: '2026-11-09T00:20:00.000Z', exitedAt: '2026-11-09T01:20:00.000Z', dwellMin: 50, endedBy: 'exit' }]);
    expect((await w.an.get(`/api/vessels/${id}/visits?from=2026-11-09T00:00:00Z&to=2026-11-09T02:00:00Z&minDwellMin=60`)).body).toEqual([]); // 通過(60 分未満)は除く
  });
  it('期間の指定: 逆・32 日超・日時でない値は 422。省略は直近 24 時間', async () => {
    const w = await world(); const id = await w.vessel();
    expect((await w.an.get(`/api/vessels/${id}/track?from=2026-11-09T02:00:00Z&to=2026-11-09T01:00:00Z`)).status).toBe(422);
    expect((await w.an.get(`/api/vessels/${id}/track?from=2026-01-01T00:00:00Z&to=2026-11-09T00:00:00Z`)).status).toBe(422);
    expect((await w.an.get(`/api/vessels/${id}/track?from=yesterday`)).status).toBe(422);
    await w.send(id, voyage);
    expect((await w.an.get(`/api/vessels/${id}/track`)).body.points).toBe(9);
  });
});

describe('いまの状況', () => {
  it('港の中にいる船(最新の位置が 30 分以内で半径以内)。古い位置・港の外は含めない', async () => {
    const w = await world(); const z = await w.port();
    const inPort = await w.vessel('停泊中', '431000001'); const gone = await w.vessel('出港済み', '431000002'); const stale = await w.vessel('古い', '431000003');
    await w.send(inPort, [pos(60, 5000), pos(80, 5100)]); await w.send(gone, voyage); await w.send(stale, [pos(0, 5000)]); // 01:30Z の時点で、停泊中の最新は 01:20Z(10 分前)
    const r = (await w.an.get(`/api/zones/${z}/vessels`)).body;
    expect(r.map((x: any) => x.name)).toEqual(['停泊中']); expect(r[0]).toMatchObject({ lastSeen: '2026-11-09T01:20:00.000Z', distanceM: 100 });
    w.clock.set('2026-11-09T11:00:00'); // 02:00Z: 最新から 40 分たち、鮮度の上限(30 分)を過ぎた
    expect((await w.an.get(`/api/zones/${z}/vessels`)).body).toEqual([]);
    expect((await w.an.get('/api/zones/999/vessels')).status).toBe(404);
  });
  it('到着の見積り: 直近 30 分の平均速度で港まで。停止中・位置が少ないときは null', async () => {
    const w = await world(); const z = await w.port(); const id = await w.vessel();
    await w.send(id, [pos(60, 0), pos(70, 1500), pos(80, 3000)]); // 約 9.7 ノットで港へ(残り 2 km)
    const e = (await w.an.get(`/api/vessels/${id}/eta?zoneId=${z}`)).body;
    expect(e.zone).toBe('港'); expect(e.minutes).toBeGreaterThan(10); expect(e.minutes).toBeLessThan(15); expect(e.basedOn).toBe('2026-11-09T01:20:00.000Z');
    const parked = await w.vessel('停泊', '431000009'); await w.send(parked, [pos(60, 5000), pos(80, 5001)]);
    expect((await w.an.get(`/api/vessels/${parked}/eta?zoneId=${z}`)).body.minutes).toBeNull();
    expect((await w.an.get(`/api/vessels/${id}/eta?zoneId=999`)).status).toBe(404);
  });
});
