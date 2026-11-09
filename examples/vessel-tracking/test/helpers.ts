import { baseWorld } from './base';
export { PW, jst } from './base';
const LAT0 = 35, LON0 = 139, MPD = (Math.PI / 180) * 6_371_000;
const T0 = Date.parse('2026-11-09T00:00:00Z');
/** 基準点から東へ eastM・北へ northM メートルの位置を、T0 から min 分後の時刻で */
export const pos = (min: number, eastM: number, northM = 0) => ({ t: new Date(T0 + min * 60_000).toISOString(), lat: LAT0 + northM / MPD, lon: LON0 + eastM / (MPD * Math.cos((LAT0 * Math.PI) / 180)) });
export async function world(start = '2026-11-09T10:30:00') { // 01:30Z
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['an@x.example.com', 'analyst']]);
  const admin = w.clients['admin@x.example.com']!; const an = w.clients['an@x.example.com']!;
  const vessel = async (name = '第一丸', mmsi = '431000001') => (await admin.post('/api/vessels', { name, mmsi })).body.id as number;
  /** 基準点から東 5 km、半径 1 km の港 */
  const port = async (name = '港') => { const c = pos(0, 5000); return (await admin.post('/api/zones', { name, lat: c.lat, lon: c.lon, radiusM: 1000 })).body.id as number; };
  const send = (id: number, list: ReturnType<typeof pos>[]) => an.post(`/api/vessels/${id}/positions`, { positions: list });
  return { ...w, admin, an, vessel, port, send };
}
