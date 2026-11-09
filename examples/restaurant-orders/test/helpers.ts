import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T18:00:00') {
  const w = await baseWorld(start, [['mgr@x.example.com', 'manager'], ['wt@x.example.com', 'waiter']]);
  const mgr = w.clients['mgr@x.example.com']!; const wt = w.clients['wt@x.example.com']!;
  const item = async (name: string, priceExcl: number, station = 'kitchen', alcohol = false) => (await mgr.post('/api/menu', { name, priceExcl, station, alcohol })).body.id as number;
  const table = async (label = 'T1', seats = 4) => (await mgr.post('/api/tables', { label, seats })).body.id as number;
  const visit = async (tableId: number, guests = 3, service = 'dine_in') => (await wt.post('/api/visits', { tableId, guests, service })).body.id as number;
  const order = (visitId: number, items: { menuItemId: number; qty: number }[], headers?: Record<string, string>) => wt.post(`/api/visits/${visitId}/lines`, { items }, headers);
  return { ...w, mgr, wt, item, table, visit, order };
}
