import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world() {
  const w = await baseWorld('2026-11-09T10:00:00', [['admin@x.example.com', 'admin'], ['a@x.example.com', 'dj'], ['b@x.example.com', 'dj']]);
  const admin = w.clients['admin@x.example.com']!; const a = w.clients['a@x.example.com']!; const b = w.clients['b@x.example.com']!;
  const add = async (title: string, bpm: number, key: string, energy = 6, artist = 'DJ X') => (await a.post('/api/tracks', { title, artist, bpm, key, energy })).body.id as number;
  return { ...w, admin, a, b, add };
}
