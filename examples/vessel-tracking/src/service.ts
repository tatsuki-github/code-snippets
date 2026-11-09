import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { cleanTrack, etaMinutes, haversineM, segments, zoneVisits, type Pt, type Zone } from './lib/trackEvents';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'analyst' };
type Row = Record<string, any>;
export const MAX_BATCH = 1000; export const FRESH_MIN = 30; export const MAX_RANGE_DAYS = 31;
const iso = (ms: number) => new Date(ms).toISOString();

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const unique = <T>(fn: () => T, msg: string) => { try { return fn(); } catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', msg); throw e; } };
  const vessel = (id: number) => { const r = db.prepare('SELECT * FROM vessels WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '船が見つかりません'); return r; };
  const zone = (id: number) => { const r = db.prepare('SELECT * FROM zones WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', 'ゾーンが見つかりません'); return r; };
  const toZone = (z: Row): Zone => ({ id: String(z.id), lat: z.lat, lon: z.lon, radiusM: z.radius_m });
  const window = (from?: string, to?: string) => {
    const f = from ? Date.parse(from) : now().getTime() - 24 * 3_600_000; const t = to ? Date.parse(to) : now().getTime();
    if (!(t > f)) throw new AppError('invalid', '期間が逆です');
    if (t - f > MAX_RANGE_DAYS * 86_400_000) throw new AppError('invalid', `期間は ${MAX_RANGE_DAYS} 日までです`);
    return { f, t };
  };
  const points = (vesselId: number, f: number, t: number): Pt[] => (db.prepare('SELECT t, lat, lon FROM positions WHERE vessel_id = ? AND t >= ? AND t <= ? ORDER BY t').all(vesselId, f, t) as Row[]).map((r) => ({ t: r.t, lat: r.lat, lon: r.lon }));

  const addVessel = (a: Actor, i: { name: string; mmsi: string }) => write(a, () => { adminOnly(a); return unique(() => ({ id: Number(db.prepare('INSERT INTO vessels (name, mmsi, created_at) VALUES (?, ?, ?)').run(i.name, i.mmsi, now().toISOString()).lastInsertRowid) }), '同じ MMSI の船があります'); });
  const addZone = (a: Actor, i: { name: string; lat: number; lon: number; radiusM: number }) => write(a, () => { adminOnly(a); return unique(() => ({ id: Number(db.prepare('INSERT INTO zones (name, lat, lon, radius_m) VALUES (?, ?, ?, ?)').run(i.name, i.lat, i.lon, i.radiusM).lastInsertRowid) }), '同じ名前のゾーンがあります'); });
  /** 位置の一括登録。同じ船・同じ時刻は重複として数える(再送で増えない)。未来の時刻は拒否 */
  const addPositions = (a: Actor, vesselId: number, list: { t: string; lat: number; lon: number }[]) => write(a, () => {
    vessel(vesselId);
    if (list.length > MAX_BATCH) throw new AppError('invalid', `一度に登録できるのは ${MAX_BATCH} 件までです`);
    let inserted = 0, duplicates = 0; const rejected: { index: number; reason: string }[] = [];
    list.forEach((p, index) => {
      const t = Date.parse(p.t);
      if (t > now().getTime() + 5 * 60_000) { rejected.push({ index, reason: '時刻が未来です' }); return; }
      const r = db.prepare('INSERT OR IGNORE INTO positions (vessel_id, t, lat, lon) VALUES (?, ?, ?, ?)').run(vesselId, t, p.lat, p.lon);
      if (r.changes === 1) inserted++; else duplicates++;
    });
    return { inserted, duplicates, rejected };
  });
  /** 軌跡: 速度の跳び・同時刻の重複を除いた点の数、除いた点、停止と移動の区間 */
  const track = (vesselId: number, from?: string, to?: string) => {
    vessel(vesselId); const { f, t } = window(from, to);
    const c = cleanTrack(points(vesselId, f, t), { maxSpeedKn: 60 });
    return { points: c.points.length, dropped: c.dropped.map((d) => ({ at: iso(d.point.t), reason: d.reason })), segments: segments(c.points, { stopKn: 0.5, minStopMin: 10 }).map((s) => ({ kind: s.kind, from: iso(s.from), to: iso(s.to), minutes: s.minutes, distanceM: s.distanceM })) };
  };
  const visits = (vesselId: number, from?: string, to?: string, minDwellMin = 0) => {
    vessel(vesselId); const { f, t } = window(from, to);
    const zs = db.prepare('SELECT * FROM zones ORDER BY id').all() as Row[];
    const names = new Map(zs.map((z) => [String(z.id), z.name as string]));
    return zoneVisits(cleanTrack(points(vesselId, f, t)).points, zs.map(toZone), { maxGapMin: 60, minDwellMin }).map((v) => ({ zone: names.get(v.zoneId), enteredAt: iso(v.enteredAt), exitedAt: v.exitedAt === null ? null : iso(v.exitedAt), dwellMin: v.dwellMin, endedBy: v.endedBy }));
  };
  /** いまゾーンの中にいる船(最新の位置が 30 分以内で、半径以内) */
  const inside = (zoneId: number) => {
    const z = zone(zoneId); const t = now().getTime();
    const rows = db.prepare('SELECT v.id, v.name, p.t, p.lat, p.lon FROM vessels v JOIN positions p ON p.vessel_id = v.id AND p.t = (SELECT MAX(t) FROM positions WHERE vessel_id = v.id AND t <= ?) ORDER BY v.id').all(t) as Row[];
    return rows.filter((r) => t - r.t <= FRESH_MIN * 60_000 && haversineM({ lat: r.lat, lon: r.lon }, { lat: z.lat, lon: z.lon }) <= z.radius_m).map((r) => ({ vesselId: r.id, name: r.name, lastSeen: iso(r.t), distanceM: Math.round(haversineM({ lat: r.lat, lon: r.lon }, { lat: z.lat, lon: z.lon })) }));
  };
  const eta = (vesselId: number, zoneId: number) => {
    vessel(vesselId); const z = zone(zoneId); const t = now().getTime();
    const pts = cleanTrack(points(vesselId, t - 2 * 3_600_000, t)).points;
    return { zone: z.name, minutes: etaMinutes(pts, { lat: z.lat, lon: z.lon }, { windowMin: 30 }), basedOn: pts.length ? iso(pts[pts.length - 1]!.t) : null };
  };
  return { addVessel, addZone, addPositions, track, visits, inside, eta };
}
