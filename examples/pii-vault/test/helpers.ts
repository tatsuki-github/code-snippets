import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T09:00:00') {
  const w = await baseWorld(start, [['dpo@x.example.com', 'dpo'], ['staff@x.example.com', 'staff']]);
  const dpo = w.clients['dpo@x.example.com']!; const staff = w.clients['staff@x.example.com']!;
  const customer = async (email = 'Yamada@Example.com', name = '山田太郎', phone = '090-1234-5678') => (await staff.post('/api/customers', { name, email, phone })).body.id as number;
  const tx = (id: number, createdAt: string, amount = 1000) => staff.post(`/api/customers/${id}/transactions`, { amount, createdAt });
  return { ...w, dpo, staff, customer, tx };
}
