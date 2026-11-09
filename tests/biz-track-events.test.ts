import { describe, expect, it } from 'vitest';
import { cleanTrack, etaMinutes, haversineM, segments, speedKn, zoneVisits, type Pt } from '../scripts/catalog/biz-library/trackEvents';

const t0 = Date.parse('2026-11-09T00:00:00Z'); const M = 60_000;
const LAT0 = 35; const MPD = (Math.PI / 180) * 6_371_000; // 1 度あたりの m
/** 基準点(lat 35, lon 139)から東へ eastM メートル・北へ northM メートルの点 */
const at = (min: number, eastM: number, northM = 0): Pt => ({ t: t0 + min * M, lat: LAT0 + northM / MPD, lon: 139 + eastM / (MPD * Math.cos((LAT0 * Math.PI) / 180)) });

describe('haversineM / speedKn', () => {
  it('東西 1 度 = 緯度 35 度で約 91.1 km、南北 1 度 = 約 111.2 km。同じ点は 0', () => {
    expect(haversineM({ lat: 35, lon: 139 }, { lat: 35, lon: 140 })).toBeCloseTo(91_085, -2);
    expect(haversineM({ lat: 35, lon: 139 }, { lat: 36, lon: 139 })).toBeCloseTo(111_195, -1);
    expect(haversineM({ lat: 35, lon: 139 }, { lat: 35, lon: 139 })).toBe(0);
    expect(haversineM({ lat: 0, lon: 179.9 }, { lat: 0, lon: -179.9 })).toBeCloseTo(22_239, -2); // 日付変更線をまたぐ
  });
  it('速度(ノット): 10 分で 1852 m は 6 ノット。同時刻は Infinity', () => {
    expect(speedKn(at(0, 0), at(10, 1852))).toBeCloseTo(6, 1);
    expect(speedKn(at(0, 0), at(0, 100))).toBe(Infinity);
  });
});

describe('cleanTrack', () => {
  it('時刻順に並べ、同時刻の重複と、速度が現実的でない跳び(GPS の誤り)だけを除く。跳びの後の正しい点は残す', () => {
    const r = cleanTrack([at(30, 5000), at(0, 0), at(10, 1000), at(10, 1001), at(20, 1_000_000 /* 1,000 km 東 */), at(20.5, 3000)]);
    expect(r.points.map((p) => p.t)).toEqual([0, 10, 20.5, 30].map((m) => t0 + m * M));
    expect(r.dropped.map((d) => d.reason)).toEqual(['duplicate_time', 'speed_jump']);
  });
  it('不正な点・上限は例外', () => {
    expect(() => cleanTrack([{ t: t0, lat: 91, lon: 0 }])).toThrow(/invalid point/); expect(() => cleanTrack([{ t: NaN, lat: 0, lon: 0 }])).toThrow();
    expect(() => cleanTrack([], { maxSpeedKn: 0 })).toThrow(); expect(cleanTrack([])).toEqual({ points: [], dropped: [] });
  });
});

describe('segments', () => {
  const run = (kn: number, from: number, to: number, startE: number): Pt[] => Array.from({ length: (to - from) / 10 + 1 }, (_, i) => at(from + i * 10, startE + kn * 0.514444 * 60 * i * 10));
  it('移動 → 停止(10 分以上) → 移動 に区切る。各区間の分と距離', () => {
    const moving = run(10, 0, 30, 0); const stopE = 10 * 0.514444 * 60 * 30;
    const pts = [...moving, at(40, stopE + 1), at(50, stopE + 2), at(60, stopE + 3), at(70, stopE + 4)];
    const s = segments(pts);
    expect(s.map((x) => [x.kind, x.minutes])).toEqual([['moving', 30], ['stopped', 40]]);
    expect(s[0]!.distanceM).toBeGreaterThan(9000);
  });
  it('短い停止(10 分未満)は移動に含める。点が 2 つ未満なら空', () => {
    const pts = [at(0, 0), at(5, 1500), at(8, 1500), at(13, 3000)];
    expect(segments(pts).map((x) => x.kind)).toEqual(['moving']);
    expect(segments([at(0, 0)])).toEqual([]);
  });
});

describe('zoneVisits', () => {
  const zone = { id: 'port', lat: LAT0, lon: 139 + 5000 / (MPD * Math.cos((LAT0 * Math.PI) / 180)), radiusM: 1000 };
  const track = [at(0, 0), at(10, 3000), at(20, 4300) /* 700 m: 入域 */, at(30, 4900), at(40, 5200), at(50, 6150) /* 1150 m: 出域半径(1200)の内側 */, at(60, 6500) /* 1500 m: 出域 */];
  it('半径内に入った時刻から、域内にいた最後の点までが滞在。出域半径(既定 1.2 倍)の内側の揺れは滞在のまま', () => {
    const v = zoneVisits(track, [zone]);
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ zoneId: 'port', enteredAt: t0 + 20 * M, lastInsideAt: t0 + 50 * M, exitedAt: t0 + 60 * M, dwellMin: 30, open: false, endedBy: 'exit' });
  });
  it('境界を行き来しても(半径 1000 m と 1100 m を往復)入出域を繰り返さない', () => {
    const jitter = [at(0, 4000), at(5, 4100 + 1), at(10, 3880), at(15, 4000 - 100 + 300), at(20, 3850), at(25, 4100)];
    const v = zoneVisits(jitter, [zone]);
    expect(v).toHaveLength(1); expect(v[0]!.endedBy).toBe('end_of_data'); expect(v[0]!.open).toBe(true);
  });
  it('データが途切れたら gap で閉じ、通過(minDwellMin 未満)は除く。複数のゾーン・入域前に出るだけの軌跡', () => {
    const gappy = [at(0, 4500), at(10, 4600), at(200, 4700), at(210, 4800)];
    const v = zoneVisits(gappy, [zone], { maxGapMin: 60 });
    expect(v.map((x) => [x.endedBy, x.dwellMin])).toEqual([['gap', 10], ['end_of_data', 10]]);
    expect(zoneVisits(track, [zone], { minDwellMin: 60 })).toEqual([]);
    expect(zoneVisits([at(0, 0), at(10, 100)], [zone])).toEqual([]);
    expect(zoneVisits(track, [zone, { ...zone, id: 'far', lat: 40 }]).map((x) => x.zoneId)).toEqual(['port']);
  });
  it('不正なゾーン(半径 0・出域半径が半径より小さい)は例外', () => {
    expect(() => zoneVisits(track, [{ ...zone, radiusM: 0 }])).toThrow(/invalid zone/); expect(() => zoneVisits(track, [{ ...zone, exitRadiusM: 500 }])).toThrow();
  });
});

describe('etaMinutes', () => {
  it('直近の平均速度で目的地までの分。停止中・点が少ないときは null。速度を指定できる', () => {
    const pts = [at(0, 0), at(10, 3086.664), at(20, 6173.328)]; // 10 ノット
    expect(etaMinutes(pts, { lat: LAT0, lon: at(0, 16_000).lon })).toBeCloseTo(((16_000 - 6173.328) / (10 * 0.514444)) / 60, 0);
    expect(etaMinutes([at(0, 0), at(30, 1)], { lat: LAT0, lon: 140 })).toBeNull();
    expect(etaMinutes([at(0, 0)], { lat: LAT0, lon: 140 })).toBeNull(); expect(etaMinutes([], { lat: 0, lon: 0 })).toBeNull();
    expect(etaMinutes([at(0, 0)], { lat: LAT0, lon: at(0, 1852).lon }, { speedKn: 6 })).toBeCloseTo(10, 0);
  });
});
