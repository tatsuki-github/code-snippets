import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T09:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['a@x.example.com', 'member'], ['b@x.example.com', 'member']]);
  const admin = w.clients['admin@x.example.com']!; const a = w.clients['a@x.example.com']!; const b = w.clients['b@x.example.com']!;
  const room = (await admin.post('/api/rooms', { name: '会議室A', floor: 5, capacity: 8 })).body.id as number;
  const book = (c: typeof a, date: string, start: string, end: string, title = '打合せ', roomId = room) => c.post('/api/reservations', { roomId, date, start, end, title });
  const series = (c: typeof a, rule: object, extra: object = {}) => c.post('/api/series', { roomId: room, title: '定例', start: '10:00', end: '11:00', rule, ...extra });
  const list = async (from = '2026-11-01', to = '2027-03-31') => (await a.get(`/api/rooms/${room}/reservations?from=${from}&to=${to}`)).body as { id: number; date: string; status: string; seriesId: number | null }[];
  return { ...w, admin, a, b, room, book, series, list };
}
