import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T18:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['op@x.example.com', 'operator']]);
  const admin = w.clients['admin@x.example.com']!; const op = w.clients['op@x.example.com']!;
  const machine = async (name = 'M1', extra: object = {}) => (await admin.post('/api/machines', { name, line: 'A', idealCycleSec: 30, shiftStart: '08:00', shiftEnd: '17:00', breaks: [{ start: '12:00', end: '13:00' }], ...extra })).body.id as number;
  const down = (id: number, from: string, to: string, reason = '故障', date = '2026-11-09') => op.post(`/api/machines/${id}/downtimes`, { start: `${date}T${from}:00+09:00`, end: `${date}T${to}:00+09:00`, reason });
  const prod = (id: number, total: number, good: number, date = '2026-11-09') => op.put(`/api/machines/${id}/production`, { date, total, good });
  return { ...w, admin, op, machine, down, prod };
}
