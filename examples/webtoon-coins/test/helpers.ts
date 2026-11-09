import { baseWorld } from './base';
export { PW, jst } from './base';
export async function world(start = '2026-11-09T10:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['a@x.example.com', 'reader'], ['b@x.example.com', 'reader']]);
  const admin = w.clients['admin@x.example.com']!; const a = w.clients['a@x.example.com']!; const b = w.clients['b@x.example.com']!;
  /** 作品: 最初の 2 話は無料、公開から 30 日後に無料開放、チケットは最大 2 枚・60 分ごとに回復。5 話まで(各 50 コイン) */
  const work = async (extra: object = {}) => {
    const id = (await admin.post('/api/works', { title: '星空学園', freeFirst: 2, freeAfterDays: 30, ticketMax: 2, ticketIntervalMin: 60, ...extra })).body.id as number;
    const eps: number[] = [];
    for (let no = 1; no <= 5; no++) eps.push((await admin.post(`/api/works/${id}/episodes`, { no, title: `第${no}話`, releasedAt: '2026-11-01T00:00:00+09:00', priceCoins: 50 })).body.id);
    return { id, eps };
  };
  return { ...w, admin, a, b, work };
}
