import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T09:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['staff@x.example.com', 'staff']]);
  const admin = w.clients['admin@x.example.com']!; const staff = w.clients['staff@x.example.com']!;
  const setup = async (price = 10.84) => { await admin.put('/api/settings/unit-price', { unitPrice: price }); await admin.post('/api/service-codes', { code: 'LV', name: '生活介護', units: 1200 }); };
  const client = async (name = '山田花子', category = 'general1', recipientNo = '1234567890', grantedDays = 22) => (await admin.post('/api/clients', { name, recipientNo, category, grantedDays })).body.id as number;
  const serve = async (id: number, days: number[], ym = '2026-10') => { for (const d of days) { const r = await staff.put(`/api/clients/${id}/records`, { date: `${ym}-${String(d).padStart(2, '0')}`, code: 'LV' }); if (r.status !== 200) throw new Error(JSON.stringify(r.body)); } };
  return { ...w, admin, staff, setup, client, serve };
}
