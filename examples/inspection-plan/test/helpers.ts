import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T09:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['ins@x.example.com', 'inspector']]);
  const admin = w.clients['admin@x.example.com']!; const ins = w.clients['ins@x.example.com']!;
  const asset = async (name: string, nextDue: string, intervalMonths = 12, kind = '橋梁') => (await admin.post('/api/assets', { name, kind, intervalMonths, nextDue })).body.id as number;
  const inspect = (id: number, doneOn: string, grade = 'A', c = ins) => c.post(`/api/assets/${id}/inspections`, { doneOn, grade });
  /** 橋A(12 か月・11/30)・橋B(12 か月・11/13)・トンネルC(6 か月・10/20 に期限切れ)・信号D(24 か月・2027-06-01) */
  const seed = async () => ({ A: await asset('橋A', '2026-11-30'), B: await asset('橋B', '2026-11-13'), C: await asset('トンネルC', '2026-10-20', 6, 'トンネル'), D: await asset('信号D', '2027-06-01', 24, '信号機') });
  return { ...w, admin, ins, asset, inspect, seed };
}
