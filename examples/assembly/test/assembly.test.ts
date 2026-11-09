import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('招集', () => {
  it('会日の 14 日前までに通知する。議案が無いと通知できない。通知後は議案を足せない', async () => {
    const w = await world('2026-11-09T10:00:00');
    await w.members(3);
    const none = (await w.op.post('/api/assemblies', { title: 'X', heldOn: '2026-12-20' })).body.id;
    expect((await w.op.post(`/api/assemblies/${none}/notify`)).status).toBe(422);
    const late = await w.draft('2026-11-22'); // 13 日後
    const r = await w.op.post(`/api/assemblies/${late}/notify`);
    expect(r.status).toBe(422);
    expect(r.body.error.details).toEqual({ latest: '2026-11-08' });
    const ok = await w.draft('2026-11-23'); // ちょうど 14 日後
    expect((await w.op.post(`/api/assemblies/${ok}/notify`)).body).toMatchObject({ status: 'notified', members: 3 });
    expect((await w.op.post(`/api/assemblies/${ok}/agenda`, { title: '追加', kind: 'ordinary' })).status).toBe(409);
    expect((await w.op.post(`/api/assemblies/${ok}/notify`)).status).toBe(409);
  });
});

describe('議決権の行使', () => {
  it('書面・委任は会日まで、出席は会日当日だけ。全議案に答える。再提出は上書き', async () => {
    const w = await world('2026-11-09T10:00:00');
    const ids = await w.members(3);
    const a = await w.draft('2026-11-23', ['ordinary', 'special']);
    await w.op.post(`/api/assemblies/${a}/notify`);
    expect((await w.ballot(a, ids[0]!, 'attend', 'for', 'for')).status).toBe(422); // まだ会日ではない
    expect((await w.ballot(a, ids[0]!, 'written', 'for')).status).toBe(422); // 議案 2 に答えていない
    expect((await w.ballot(a, ids[0]!, 'written', 'for', 'against')).status).toBe(200);
    expect((await w.ballot(a, ids[0]!, 'written', 'against', 'against')).status).toBe(200); // 上書き
    w.clock.set('2026-11-23T10:00:00');
    expect((await w.ballot(a, ids[1]!, 'attend', 'for', 'for')).status).toBe(200);
    w.clock.set('2026-11-24T10:00:00');
    expect((await w.ballot(a, ids[2]!, 'written', 'for', 'for')).status).toBe(422); // 会日を過ぎた
    const res = (await w.op.get(`/api/assemblies/${a}/results`)).body;
    expect(res.agenda[0].members).toMatchObject({ present: 2, for: 1, against: 1 });
  });
  it('招集通知のあとに入った組合員は票を持たない。名簿・議決権のその後の変更は影響しない', async () => {
    const w = await world('2026-11-09T10:00:00');
    const ids = await w.members(2);
    const a = await w.draft('2026-11-23');
    await w.op.post(`/api/assemblies/${a}/notify`);
    const late = (await w.op.post('/api/members', { name: '新規', unit: '301', votes: 5 })).body.id;
    expect((await w.ballot(a, late, 'written', 'for')).status).toBe(422);
    expect((await w.ballot(a, ids[0]!, 'written', 'for')).status).toBe(200);
    expect((await w.op.get(`/api/assemblies/${a}/results`)).body.agenda[0].votes.total).toBe(2);
  });
});

describe('閉会と結果', () => {
  it('普通決議と特別決議を別々に判定し、閉会後は結果が固定され票を受け付けない', async () => {
    const w = await world('2026-11-09T10:00:00');
    const ids = await w.members(8);
    const a = await w.draft('2026-11-23', ['ordinary', 'special']);
    await w.op.post(`/api/assemblies/${a}/notify`);
    // 6 人が賛成、2 人は欠席 → 普通は可決、特別も 6/8 = 3/4 で可決
    for (const id of ids.slice(0, 6)) await w.ballot(a, id, 'written', 'for', 'for');
    expect((await w.op.post(`/api/assemblies/${a}/close`)).status).toBe(422); // 会日の前
    w.clock.set('2026-11-23T15:00:00');
    expect((await w.op.post(`/api/assemblies/${a}/close`)).body.results).toEqual([{ no: 1, passed: true }, { no: 2, passed: true }]);
    expect((await w.ballot(a, ids[6]!, 'attend', 'against', 'against')).status).toBe(409);
    expect((await w.op.post(`/api/assemblies/${a}/close`)).status).toBe(409);
    const csv = (await w.op.get(`/api/assemblies/${a}/results.csv`)).body as string;
    expect(csv).toContain('2,第 2 号議案,special,6,6,0,0,6,6,可決');
  });
  it('特別決議は欠席が反対と同じ: 5/8 では否決。定足数割れの普通決議も否決', async () => {
    const w = await world('2026-11-09T10:00:00');
    const ids = await w.members(8);
    const a = await w.draft('2026-11-23', ['special']);
    await w.op.post(`/api/assemblies/${a}/notify`);
    for (const id of ids.slice(0, 5)) await w.ballot(a, id, 'proxy', 'for');
    w.clock.set('2026-11-23T15:00:00');
    expect((await w.op.post(`/api/assemblies/${a}/close`)).body.results).toEqual([{ no: 1, passed: false }]);
    const b = await w.draft('2026-12-20');
    await w.op.post(`/api/assemblies/${b}/notify`).then((r) => expect(r.status).toBe(200));
    for (const id of ids.slice(0, 3)) await w.ballot(b, id, 'written', 'for');
    w.clock.set('2026-12-20T15:00:00');
    const closed = await w.op.post(`/api/assemblies/${b}/close`);
    expect(closed.body.results).toEqual([{ no: 1, passed: false }]);
    expect((await w.op.get(`/api/assemblies/${b}/results`)).body.agenda[0].reasons).toContain('組合員数の定足数に達していない');
  });
});
