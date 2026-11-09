import { cleanTrack, etaMinutes, segments, zoneVisits, type Pt } from './trackEvents';

const t0 = Date.parse('2026-11-09T00:00:00Z');
const pt = (min: number, lon: number, lat = 35): Pt => ({ t: t0 + min * 60_000, lat, lon });
const track = [pt(0, 139.0), pt(10, 139.03), pt(20, 139.06), pt(21, 150.0) /* GPS の誤り */, pt(30, 139.09), pt(40, 139.0901), pt(55, 139.0902), pt(70, 139.0902)];
const { points, dropped } = cleanTrack(track);
console.log(dropped.map((d) => d.reason)); // ['speed_jump']
console.log(segments(points).map((s) => `${s.kind} ${s.minutes}分`)); // 移動 30 分 → 停止 40 分
console.log(zoneVisits(points, [{ id: '港', lat: 35, lon: 139.0902, radiusM: 500 }])); // 入域 〜 滞在
console.log(etaMinutes(points.slice(0, 4), { lat: 35, lon: 139.2 })); // 直近の速度での到着までの分
