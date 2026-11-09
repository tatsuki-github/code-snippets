import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('閲覧権', () => {
  it('先行無料(最初の 2 話)は読める。3 話以降は値段と無料になる時刻(公開から 30 日後)を返す', async () => {
    const w = await world(); const { eps } = await w.work();
    expect((await w.a.get(`/api/episodes/${eps[1]}/access`)).body).toEqual({ allowed: true, via: 'free_first' });
    expect((await w.a.get(`/api/episodes/${eps[2]}/access`)).body).toEqual({ allowed: false, via: null, priceCoins: 50, freeAt: '2026-11-30T15:00:00.000Z' }); // 2026-11-01 00:00 JST の 30 日後 = 12/1 00:00 JST
    w.clock.set('2026-12-02T00:00:00'); // 公開から 30 日たつと無料開放
    expect((await w.a.get(`/api/episodes/${eps[2]}/access`)).body).toEqual({ allowed: true, via: 'free_after' });
  });
  it('未公開の話は読めず、閲覧権も作れない', async () => {
    const w = await world(); const id = (await w.admin.post('/api/works', { title: '近日公開' })).body.id;
    const ep = (await w.admin.post(`/api/works/${id}/episodes`, { no: 1, title: '第1話', releasedAt: '2026-11-20T00:00:00+09:00', priceCoins: 10 })).body.id;
    expect((await w.a.get(`/api/episodes/${ep}/access`)).body.allowed).toBe(false);
    expect((await w.a.post(`/api/episodes/${ep}/unlock`, { method: 'coins' })).status).toBe(409);
  });
});

describe('待てば無料(チケット)', () => {
  it('チケットで 48 時間読める。残りは作品ごと・利用者ごと。使い切ると次の回復までの分を返し、時間がたてば使える', async () => {
    const w = await world(); const { id, eps } = await w.work();
    const r = await w.a.post(`/api/episodes/${eps[2]}/unlock`, { method: 'ticket' });
    expect(r.body).toMatchObject({ via: 'ticket', tickets: 1 }); expect(r.body.until).toBe('2026-11-11T01:00:00.000Z');
    expect((await w.a.get(`/api/episodes/${eps[2]}/access`)).body).toMatchObject({ allowed: true, via: 'ticket' });
    expect((await w.a.post(`/api/episodes/${eps[2]}/unlock`, { method: 'ticket' })).status).toBe(409); // すでに読める
    expect((await w.a.post(`/api/episodes/${eps[3]}/unlock`, { method: 'ticket' })).body.tickets).toBe(0);
    const none = await w.a.post(`/api/episodes/${eps[4]}/unlock`, { method: 'ticket' });
    expect(none.status).toBe(409); expect(none.body.error.details.waitMs).toBe(60 * 60_000);
    expect((await w.b.get(`/api/works/${id}/tickets`)).body).toMatchObject({ tickets: 2, nextAt: null }); // 別の利用者は満タン
    w.clock.set('2026-11-09T10:30:00');
    expect((await w.a.get(`/api/works/${id}/tickets`)).body).toEqual({ tickets: 0, max: 2, nextAt: '2026-11-09T02:00:00.000Z' });
    w.clock.set('2026-11-09T11:00:00');
    expect((await w.a.post(`/api/episodes/${eps[4]}/unlock`, { method: 'ticket' })).status).toBe(201);
  });
  it('チケットの期限(48 時間)を過ぎると読めなくなる', async () => {
    const w = await world(); const { eps } = await w.work();
    await w.a.post(`/api/episodes/${eps[2]}/unlock`, { method: 'ticket' });
    w.clock.set('2026-11-11T09:59:00'); expect((await w.a.get(`/api/episodes/${eps[2]}/access`)).body.allowed).toBe(true);
    w.clock.set('2026-11-11T10:00:00'); expect((await w.a.get(`/api/episodes/${eps[2]}/access`)).body.allowed).toBe(false);
  });
});

describe('コイン', () => {
  it('同じ決済番号の再送は一度だけ反映。内容が違えば 422', async () => {
    const w = await world();
    expect((await w.a.post('/api/coins/topup', { coins: 120, paymentRef: 'pay-1' })).body).toEqual({ balance: 120, replayed: false });
    expect((await w.a.post('/api/coins/topup', { coins: 120, paymentRef: 'pay-1' })).body).toEqual({ balance: 120, replayed: true });
    expect((await w.a.post('/api/coins/topup', { coins: 200, paymentRef: 'pay-1' })).status).toBe(422);
    expect((await w.b.post('/api/coins/topup', { coins: 120, paymentRef: 'pay-1' })).status).toBe(422); // 他人の決済番号
    expect((await w.a.post('/api/coins/topup', { coins: 0, paymentRef: 'pay-2' })).status).toBe(422);
    expect((await w.a.get('/api/coins')).body).toEqual({ balance: 120 });
  });
  it('コインで購入すると永続の閲覧権。残高不足は 409 で何も引かない。二重購入は 409 で二重に引かない', async () => {
    const w = await world(); const { eps } = await w.work();
    await w.a.post('/api/coins/topup', { coins: 120, paymentRef: 'pay-1' });
    expect((await w.a.post(`/api/episodes/${eps[2]}/unlock`, { method: 'coins' })).body).toEqual({ via: 'purchase', balance: 70 });
    expect((await w.a.post(`/api/episodes/${eps[2]}/unlock`, { method: 'coins' })).status).toBe(409);
    expect((await w.a.post(`/api/episodes/${eps[3]}/unlock`, { method: 'coins' })).body.balance).toBe(20);
    const short = await w.a.post(`/api/episodes/${eps[4]}/unlock`, { method: 'coins' });
    expect(short.status).toBe(409); expect(short.body.error.details).toEqual({ balance: 20, price: 50 });
    expect((await w.a.get('/api/coins')).body.balance).toBe(20);
    w.clock.set('2027-06-01T00:00:00'); // 購入は期限なし(無料開放の前でも読める)
    expect((await w.a.get(`/api/episodes/${eps[3]}/access`)).body.allowed).toBe(true);
  });
  it('同時に 2 回押されても、購入は 1 回だけ(二重に引かない)', async () => {
    const w = await world(); const { eps } = await w.work();
    await w.a.post('/api/coins/topup', { coins: 100, paymentRef: 'pay-1' });
    const rs = await Promise.all([w.a.post(`/api/episodes/${eps[2]}/unlock`, { method: 'coins' }), w.a.post(`/api/episodes/${eps[2]}/unlock`, { method: 'coins' })]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await w.a.get('/api/coins')).body.balance).toBe(50);
  });
  it('コインの増減は追記専用。管理者以外は作品・話を作れない。存在しない話は 404', async () => {
    const w = await world(); await w.a.post('/api/coins/topup', { coins: 10, paymentRef: 'p' });
    expect(() => w.db.prepare('UPDATE coin_ledger SET delta = 999').run()).toThrow(/append-only/); expect(() => w.db.prepare('DELETE FROM coin_ledger').run()).toThrow(/append-only/);
    expect((await w.a.post('/api/works', { title: 'x' })).status).toBe(403);
    expect((await w.a.get('/api/episodes/999/access')).status).toBe(404);
    expect((await w.admin.post('/api/works', { title: '星空学園' })).status).toBe(201); expect((await w.admin.post('/api/works', { title: '星空学園' })).status).toBe(409);
  });
});
