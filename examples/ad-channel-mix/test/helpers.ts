import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T10:00:00') { // 月曜日
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['mk@x.example.com', 'marketer']]);
  const admin = w.clients['admin@x.example.com']!; const mk = w.clients['mk@x.example.com']!;
  const channel = async (name: string, extra: object = {}) => (await admin.post('/api/channels', { name, ...extra })).body.id as number;
  const weeks = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26'];
  /** 週ごとの [出稿額, 応募数] を入れる(古い週から) */
  const feed = async (id: number, rows: [number, number][]) => { for (const [i, [spend, applications]] of rows.entries()) await mk.put(`/api/channels/${id}/stats`, { weekStart: weeks[weeks.length - rows.length + i], spend, applications }); };
  return { ...w, admin, mk, channel, feed };
}
