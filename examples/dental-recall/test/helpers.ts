import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T09:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['staff@x.example.com', 'staff']]);
  const admin = w.clients['admin@x.example.com']!; const staff = w.clients['staff@x.example.com']!;
  let n = 0;
  const patient = async (name: string, extra: object = {}) => (await staff.post('/api/patients', { name, phone: `090-0000-${String(1000 + n++)}`, ...extra })).body.id as number;
  const visit = (id: number, date: string, kind = '定期検診') => staff.post(`/api/patients/${id}/visits`, { date, kind });
  return { ...w, admin, staff, patient, visit };
}
