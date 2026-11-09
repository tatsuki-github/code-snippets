import { baseWorld } from './base';
export { PW, jst } from './base';
export const PREFS = [
  { field: 'age', op: 'range', min: 27, max: 35, tolerance: 3, weight: 5 }, { field: 'area', op: 'in', value: ['東京', '神奈川'], weight: 3 },
  { field: 'interests', op: 'overlap', value: ['music', 'travel'], weight: 2 }, { field: 'smoker', op: 'eq', value: false, required: true },
];
export async function world(start = '2026-11-09T12:00:00') {
  const names = ['me', 'c2', 'c3', 'c4', 'c5', 'c6'];
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ...names.map((n): [string, string] => [`${n}@x.example.com`, 'member'])]);
  const cl = Object.fromEntries(names.map((n) => [n, w.clients[`${n}@x.example.com`]!])) as Record<string, (typeof w)['op']>;
  const id = Object.fromEntries(names.map((n) => [n, (w.db.prepare('SELECT id FROM users WHERE email = ?').get(`${n}@x.example.com`) as { id: number }).id])) as Record<string, number>;
  const profile = (n: string, attrs: object, prefs: object[] = [], extra: object = {}) => cl[n]!.put('/api/profile', { displayName: n.toUpperCase(), attrs, prefs, ...extra });
  /** 自分(東京・29 歳)と、相性の違う候補 5 人。候補は希望条件なし(相手→自分は満点) */
  const seed = async () => {
    await profile('me', { age: 29, area: '東京', smoker: false, email: 'secret@example.com' }, PREFS);
    await profile('c2', { age: 31, area: '東京', interests: ['music', 'travel', 'art'], smoker: false });
    await profile('c3', { age: 38, area: '神奈川', interests: ['music'], smoker: false });
    await profile('c4', { age: 29, area: '大阪', smoker: false });
    await profile('c5', { age: 30, area: '東京', interests: ['music'], smoker: true });
    await profile('c6', { age: 36, area: '東京', interests: ['music'], smoker: false });
  };
  return { ...w, cl, id, profile, seed };
}
