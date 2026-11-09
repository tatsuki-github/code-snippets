import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('時効', () => {
  it('期限の翌日から 5 年、応当日の前日に満了', async () => {
    const w = await world();
    const c = await w.claim(await w.customer(), 100000, '2026-10-31');
    expect((await w.op.get(`/api/claims/${c.id}`)).body.limitation).toMatchObject({ expiresOn: '2031-10-31', status: 'running' });
    expect(c.number).toBe('AR-2026-00001');
  });
  it('一部の入金は債務の承認 → 入金日から新たに 5 年。完済で時効管理の対象外', async () => {
    const w = await world('2028-06-01T10:00:00');
    const c = await w.claim(await w.customer(), 100000, '2026-10-31');
    const r = await w.op.post(`/api/claims/${c.id}/payments`, { amount: 30000, paidOn: '2028-06-01' });
    expect(r.body).toMatchObject({ balance: 70000, status: 'open', limitation: { expiresOn: '2033-06-01' } });
    expect((await w.op.post(`/api/claims/${c.id}/payments`, { amount: 70001, paidOn: '2028-06-01' })).status).toBe(422);
    expect((await w.op.post(`/api/claims/${c.id}/payments`, { amount: 5, paidOn: '2028-06-02' })).status).toBe(422); // 未来の入金日
    const done = await w.op.post(`/api/claims/${c.id}/payments`, { amount: 70000, paidOn: '2028-06-01' });
    expect(done.body).toMatchObject({ balance: 0, status: 'paid' });
    expect((await w.op.post(`/api/claims/${c.id}/payments`, { amount: 1, paidOn: '2028-06-01' })).status).toBe(409);
    expect((await w.op.get('/api/reports/limitation-watch?days=5000')).body).toEqual([]);
  });
  it('催告は 6 か月だけ猶予。訴訟中は進行停止、判決で 10 年。係属のない判決は 409', async () => {
    const w = await world('2031-09-01T10:00:00');
    const c = await w.claim(await w.customer(), 100000, '2026-10-31');
    expect((await w.op.post(`/api/claims/${c.id}/events`, { kind: 'judgment', on: '2031-09-01' })).status).toBe(409);
    expect((await w.op.post(`/api/claims/${c.id}/events`, { kind: 'demand', on: '2031-09-01' })).body.limitation.expiresOn).toBe('2032-03-01');
    const s = await w.op.post(`/api/claims/${c.id}/events`, { kind: 'suit', on: '2031-09-01' });
    expect(s.body.limitation).toMatchObject({ status: 'suspended', expiresOn: null });
    expect((await w.op.post(`/api/claims/${c.id}/events`, { kind: 'suit', on: '2031-09-01' })).status).toBe(409);
    expect((await w.op.post(`/api/claims/${c.id}/events`, { kind: 'judgment', on: '2031-09-01' })).body.limitation.expiresOn).toBe('2041-09-01');
  });
  it('管理表: 完成日が近い順に並べ、完成済みも出す。訴訟中は出さない', async () => {
    const w = await world('2031-10-01T10:00:00');
    const k = await w.customer();
    const soon = await w.claim(k, 100, '2026-12-15'); // 2031-12-15
    const done = await w.claim(k, 200, '2026-09-30'); // 2031-09-30 完成済み
    const far = await w.claim(k, 300, '2029-01-01');
    const suit = await w.claim(k, 400, '2026-11-01');
    await w.op.post(`/api/claims/${suit.id}/events`, { kind: 'suit', on: '2031-09-01' });
    const r = (await w.op.get('/api/reports/limitation-watch?days=90')).body;
    expect(r.map((x: any) => x.id)).toEqual([done.id, soon.id]);
    expect(r[0].limitation.status).toBe('expired');
    expect(far.id).toBeTruthy();
  });
});

describe('年齢別の滞留と貸倒', () => {
  it('取引先ごとの区分と合計、CSV', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.customer('A 社'); const b = await w.customer('B 社');
    await w.claim(a, 100, '2026-08-31'); await w.claim(a, 50, '2026-10-31'); await w.claim(b, 7, '2026-12-31');
    const r = (await w.op.get('/api/reports/aging')).body;
    expect(r.total).toEqual({ not_due: 7, d1_30: 50, d31_60: 0, d61_90: 100, d91_plus: 0 });
    const csv = (await w.op.get('/api/reports/aging.csv')).body as string;
    expect(csv).toContain('合計,7,50,0,100,0');
  });
  it('貸倒: 時効が完成していれば誰でも、そうでなければ管理者だけ。済みの債権は 409', async () => {
    const w = await world('2032-01-10T10:00:00');
    const k = await w.customer();
    const expired = await w.claim(k, 100, '2026-10-31');
    const live = await w.claim(k, 100, '2030-10-31');
    expect((await w.op.post(`/api/claims/${expired.id}/write-off`, { reason: '時効完成' })).body.status).toBe('written_off');
    expect((await w.op.post(`/api/claims/${live.id}/write-off`, { reason: '回収不能' })).status).toBe(403);
    expect((await w.admin.post(`/api/claims/${live.id}/write-off`, { reason: '回収不能' })).body.status).toBe('written_off');
    expect((await w.admin.post(`/api/claims/${live.id}/write-off`, { reason: '再度' })).status).toBe(409);
    expect((await w.op.get('/api/claims/not-an-id')).status).toBe(404);
  });
});
