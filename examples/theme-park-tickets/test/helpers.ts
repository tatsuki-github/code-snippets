import { baseWorld } from './base';
export { PW, jst } from './base';
export const CAL = { weekdayRank: 'low', weekendRank: 'normal', holidayRank: 'high', seasons: [{ from: '2026-12-26', to: '2027-01-03', rank: 'peak' }], overrides: { '2026-12-24': 'high', '2026-11-10': 'closed' } };
export async function world(start = '2026-11-09T09:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['clerk@x.example.com', 'clerk']]);
  const admin = w.clients['admin@x.example.com']!; const clerk = w.clients['clerk@x.example.com']!;
  const cfg = async (extra: object = {}) => admin.put('/api/settings', { calendar: CAL, table: (await admin.get('/api/settings')).body.table, advance: [{ daysBefore: 30, pct: 10 }, { daysBefore: 7, pct: 5 }], blackoutRanks: ['peak', 'high'], defaultCapacity: 20000, ...extra });
  await cfg();
  const buy = (date: string, births: string[], c = clerk) => c.post('/api/orders', { date, births });
  return { ...w, admin, clerk, cfg, buy };
}
