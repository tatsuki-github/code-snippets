import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T09:00:00') {
  const w = await baseWorld(start, [['mgr@x.example.com', 'manager'], ['sup@x.example.com', 'supervisor']]);
  const mgr = w.clients['mgr@x.example.com']!; const sup = w.clients['sup@x.example.com']!;
  const site = async (name = '〇〇ビル新築', extra: object = {}) => (await mgr.post('/api/sites', { name, startDate: '2026-11-09', ...extra })).body.id as number;
  const task = async (siteId: number, name: string, days: number, needs: { taskId: number; lag?: number }[] = [], trade = '土工', extra: object = {}) =>
    (await mgr.post(`/api/sites/${siteId}/tasks`, { name, trade, days, needs, ...extra })).body.id as number;
  return { ...w, mgr, sup, site, task };
}
