import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T16:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['op@x.example.com', 'operator']]);
  const admin = w.clients['admin@x.example.com']!; const op = w.clients['op@x.example.com']!;
  const charger = async (name = 'C1', maxKw = 6) => (await admin.post('/api/chargers', { name, maxKw })).body.id as number;
  /** 18:00 に差して翌 7:00 に出発(既定)。電池 30 kWh */
  const session = async (chargerId: number, extra: object = {}) => (await op.post('/api/sessions', { chargerId, vehicle: 'リーフ', needKwh: 30, plugAt: '2026-11-09T18:00:00+09:00', readyBy: '2026-11-10T07:00:00+09:00', ...extra })).body.id as number;
  const run = (from = '2026-11-10T00:00:00+09:00', to = '2026-11-10T23:59:00+09:00') => admin.post('/api/plans/run', { from, to });
  return { ...w, admin, op, charger, session, run };
}
