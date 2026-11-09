/**
 * 位置情報の軌跡（船舶・車両・配送員）からイベントを取り出す純粋関数。
 * - haversineM / speedKn: 2 点間の距離（m）と速度（ノット）
 * - cleanTrack: 時刻順に並べ、同時刻の重複を除き、速度が現実的でない跳び（GPS の誤り）を除く。除いた点とその理由を返す
 * - segments: 速度が stopKn 以下の状態が minStopMin 分以上続いたら「停止」、それ以外を「移動」に区切る（短い停止は移動に含める）
 * - zoneVisits: ゾーン（円）への入出域。入るのは半径以内、出るのは「出域半径」を超えたとき（既定は半径の 1.2 倍）で、境界での出入りの揺れ（チャタリング）を防ぐ。
 *     滞在時間は入域の点から、域内にいた最後の点まで。データが maxGapMin 分以上途切れたら gap でいったん閉じる。minDwellMin 未満の通過は除く。最後まで域内なら open
 * - etaMinutes: 目的地までの直線距離を、直近の平均速度（または指定の速度）で割った到着までの分（停止中は null）
 * 緯度経度は度、時刻はミリ秒（UTC）。地球は半径 6371 km の球とみなす（短距離の目安であり、航路・陸地は考えない）。
 */
const R = 6_371_000; const KN = 0.514444;
export type Pt = { t: number; lat: number; lon: number };
const rad = (d: number) => (d * Math.PI) / 180;
function checkPt(p: Pt) { if (!Number.isFinite(p.t) || !(p.lat >= -90 && p.lat <= 90) || !(p.lon >= -180 && p.lon <= 180)) throw new RangeError('invalid point'); }
export function haversineM(a: Pick<Pt, 'lat' | 'lon'>, b: Pick<Pt, 'lat' | 'lon'>): number {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const speedKn = (a: Pt, b: Pt): number => (b.t === a.t ? Infinity : haversineM(a, b) / (Math.abs(b.t - a.t) / 1000) / KN);

export type Dropped = { point: Pt; reason: 'duplicate_time' | 'speed_jump' };
export function cleanTrack(points: readonly Pt[], o: { maxSpeedKn?: number } = {}): { points: Pt[]; dropped: Dropped[] } {
  const max = o.maxSpeedKn ?? 60;
  if (!(max > 0)) throw new RangeError('maxSpeedKn must be positive');
  for (const p of points) checkPt(p);
  const sorted = [...points].sort((a, b) => a.t - b.t);
  const out: Pt[] = []; const dropped: Dropped[] = [];
  for (const p of sorted) {
    const last = out[out.length - 1];
    if (last && p.t === last.t) { dropped.push({ point: p, reason: 'duplicate_time' }); continue; }
    if (last && speedKn(last, p) > max) { dropped.push({ point: p, reason: 'speed_jump' }); continue; } // 直前の確かな点からの速度で判定（跳んだ点だけを除く）
    out.push(p);
  }
  return { points: out, dropped };
}

export type Segment = { kind: 'moving' | 'stopped'; from: number; to: number; minutes: number; distanceM: number };
export function segments(points: readonly Pt[], o: { stopKn?: number; minStopMin?: number } = {}): Segment[] {
  const stopKn = o.stopKn ?? 0.5, minStop = (o.minStopMin ?? 10) * 60_000;
  if (points.length < 2) return [];
  // 隣り合う点の間を、停止/移動に分ける
  const raw = points.slice(1).map((p, i) => ({ kind: (speedKn(points[i]!, p) <= stopKn ? 'stopped' : 'moving') as Segment['kind'], from: points[i]!.t, to: p.t, d: haversineM(points[i]!, p) }));
  const merged: { kind: Segment['kind']; from: number; to: number; d: number }[] = [];
  for (const s of raw) { const l = merged[merged.length - 1]; if (l && l.kind === s.kind) { l.to = s.to; l.d += s.d; } else merged.push({ ...s }); }
  // 短い停止は移動に含め、隣り合う移動をつなぐ
  const fixed = merged.map((m) => (m.kind === 'stopped' && m.to - m.from < minStop ? { ...m, kind: 'moving' as const } : m));
  const out: Segment[] = [];
  for (const m of fixed) { const l = out[out.length - 1]; if (l && l.kind === m.kind) { l.to = m.to; l.distanceM += m.d; l.minutes = (l.to - l.from) / 60_000; } else out.push({ kind: m.kind, from: m.from, to: m.to, minutes: (m.to - m.from) / 60_000, distanceM: m.d }); }
  return out.map((s) => ({ ...s, distanceM: Math.round(s.distanceM) }));
}

export type Zone = { id: string; lat: number; lon: number; radiusM: number; /** 出域とみなす半径（既定は radiusM の 1.2 倍）。 */ exitRadiusM?: number };
export type Visit = { zoneId: string; enteredAt: number; lastInsideAt: number; exitedAt: number | null; dwellMin: number; open: boolean; endedBy: 'exit' | 'gap' | 'end_of_data' };
export function zoneVisits(points: readonly Pt[], zones: readonly Zone[], o: { maxGapMin?: number; minDwellMin?: number } = {}): Visit[] {
  const maxGap = (o.maxGapMin ?? 60) * 60_000, minDwell = (o.minDwellMin ?? 0) * 60_000;
  for (const z of zones) { if (!(z.radiusM > 0) || (z.exitRadiusM !== undefined && z.exitRadiusM < z.radiusM)) throw new RangeError(`invalid zone: ${z.id}`); }
  const visits: Visit[] = [];
  for (const z of zones) {
    const exitR = z.exitRadiusM ?? z.radiusM * 1.2;
    let cur: { enteredAt: number; lastInsideAt: number } | null = null; let prevT: number | null = null;
    const close = (exitedAt: number | null, endedBy: Visit['endedBy']) => {
      if (!cur) return;
      const dwell = cur.lastInsideAt - cur.enteredAt;
      if (dwell >= minDwell) visits.push({ zoneId: z.id, enteredAt: cur.enteredAt, lastInsideAt: cur.lastInsideAt, exitedAt, dwellMin: Math.round(dwell / 600) / 100, open: endedBy === 'end_of_data', endedBy });
      cur = null;
    };
    for (const p of points) {
      const d = haversineM(p, z);
      if (cur && prevT !== null && p.t - prevT > maxGap) close(null, 'gap');
      if (!cur) { if (d <= z.radiusM) cur = { enteredAt: p.t, lastInsideAt: p.t }; }
      else if (d > exitR) close(p.t, 'exit');
      else if (d <= exitR) cur.lastInsideAt = p.t; // 出域半径の内側にいる間は滞在中
      prevT = p.t;
    }
    close(null, 'end_of_data');
  }
  return visits.sort((a, b) => a.enteredAt - b.enteredAt || (a.zoneId < b.zoneId ? -1 : 1));
}

export function etaMinutes(points: readonly Pt[], dest: Pick<Pt, 'lat' | 'lon'>, o: { speedKn?: number; windowMin?: number } = {}): number | null {
  if (points.length < 1) return null;
  const last = points[points.length - 1]!;
  let kn = o.speedKn;
  if (kn === undefined) {
    const from = last.t - (o.windowMin ?? 30) * 60_000; const win = points.filter((p) => p.t >= from);
    if (win.length < 2) return null;
    kn = (win.slice(1).reduce((s, p, i) => s + haversineM(win[i]!, p), 0) / ((last.t - win[0]!.t) / 1000)) / KN;
  }
  if (!(kn > 0.5)) return null; // 停止中は到着を見積もらない
  return Math.round(haversineM(last, dest) / (kn * KN) / 60 * 10) / 10;
}
