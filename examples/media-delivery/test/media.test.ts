import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('購入とレンタル', () => {
  it('購入は永続。二重の購入は 409。本棚に出る', async () => {
    const w = await world();
    const c = await w.content();
    expect((await w.op.post(`/api/contents/${c}/purchase`, { mode: 'buy' })).status).toBe(201);
    expect((await w.op.post(`/api/contents/${c}/purchase`, { mode: 'buy' })).status).toBe(409);
    expect((await w.op.post(`/api/contents/${c}/purchase`, { mode: 'rent' })).status).toBe(409);
    expect((await w.op.get('/api/library')).body).toEqual([{ contentId: c, title: '映画 A', kind: 'purchase', until: null }]);
    expect((await w.play(w.op, c)).status).toBe(200);
  });
  it('レンタル: 初回の再生から 48 時間。再生前は購入から 14 日。作品がレンタル不可なら 422', async () => {
    const w = await world('2026-11-09T09:00:00');
    const c = await w.content();
    await w.op.post(`/api/contents/${c}/purchase`, { mode: 'rent' });
    w.clock.set('2026-11-12T20:00:00');
    const first = await w.play(w.op, c);
    expect(first.body).toMatchObject({ startedRental: true, via: { kind: 'rental', until: '2026-11-14T11:00:00.000Z' } });
    w.clock.set('2026-11-14T19:59:00');
    expect((await w.play(w.op, c)).body.startedRental).toBe(false); // 2 回目は記録し直さない
    w.clock.set('2026-11-14T20:00:00');
    const over = await w.play(w.op, c);
    expect(over.status).toBe(403);
    expect(over.body.error.details).toEqual({ reason: 'expired' });
    const noRent = await w.content({ rentalPriceYen: undefined });
    expect((await w.op.post(`/api/contents/${noRent}/purchase`, { mode: 'rent' })).status).toBe(422);
  });
  it('レンタルを再生せず放置すると 14 日で切れる', async () => {
    const w = await world('2026-11-09T09:00:00');
    const c = await w.content();
    await w.op.post(`/api/contents/${c}/purchase`, { mode: 'rent' });
    w.clock.set('2026-11-23T08:59:00');
    expect((await w.play(w.op, c)).status).toBe(200);
  });
  it('返金した権利は使えない(管理者だけ。二重の返金は 409)', async () => {
    const w = await world();
    const c = await w.content();
    const { grantId } = (await w.op.post(`/api/contents/${c}/purchase`, { mode: 'buy' })).body;
    expect((await w.op.post(`/api/grants/${grantId}/refund`)).status).toBe(403);
    expect((await w.admin.post(`/api/grants/${grantId}/refund`)).status).toBe(200);
    expect((await w.admin.post(`/api/grants/${grantId}/refund`)).status).toBe(409);
    w.clock.set('2026-11-09T09:00:01');
    expect((await w.play(w.op, c)).body.error.details).toEqual({ reason: 'revoked' });
    expect((await w.op.get('/api/library')).body).toEqual([]);
  });
  it('公開前の作品は買えず、公開終了後は見られない', async () => {
    const w = await world('2026-11-09T09:00:00');
    const c = await w.content({ publishedAt: '2026-12-01T00:00:00+09:00', unpublishedAt: '2027-01-01T00:00:00+09:00' });
    expect((await w.op.post(`/api/contents/${c}/purchase`, { mode: 'buy' })).status).toBe(409);
    w.clock.set('2026-12-02T09:00:00');
    await w.op.post(`/api/contents/${c}/purchase`, { mode: 'buy' });
    expect((await w.play(w.op, c)).status).toBe(200);
    w.clock.set('2027-01-01T00:00:00');
    expect((await w.play(w.op, c)).body.error.details).toEqual({ reason: 'unpublished' });
  });
});

describe('見放題', () => {
  it('1 か月(月末にそろえる)。更新は期限を確かめて二重にしない。解約しても期限までは見られる。猶予は 3 日', async () => {
    const w = await world('2026-01-31T10:00:00');
    const c = await w.content();
    const s = (await w.op.post('/api/subscriptions', { plan: 'premium' })).body;
    expect(s.until).toBe('2026-02-28T10:00:00+09:00');
    expect((await w.op.post('/api/subscriptions', { plan: 'premium' })).status).toBe(409);
    expect((await w.play(w.op, c)).status).toBe(200);
    expect((await w.op.post(`/api/subscriptions/${s.grantId}/renew`, { expectedUntil: s.until })).status).toBe(403); // 更新は課金システム(管理者)から
    const renewed = await w.admin.post(`/api/subscriptions/${s.grantId}/renew`, { expectedUntil: s.until });
    expect(renewed.body.until).toBe('2026-03-28T10:00:00+09:00');
    expect((await w.admin.post(`/api/subscriptions/${s.grantId}/renew`, { expectedUntil: s.until })).status).toBe(409); // 同じ通知の二重
    await w.op.post(`/api/subscriptions/${s.grantId}/cancel`);
    expect((await w.admin.post(`/api/subscriptions/${s.grantId}/renew`, { expectedUntil: renewed.body.until })).status).toBe(409);
    w.clock.set('2026-03-31T09:59:00');
    expect((await w.play(w.op, c)).status).toBe(200); // 期限 3/28 + 猶予 3 日
    w.clock.set('2026-03-31T10:00:00');
    expect((await w.play(w.op, c)).status).toBe(403);
  });
  it('見放題が有効なあいだは、レンタルの視聴時間を使わない', async () => {
    const w = await world('2026-11-09T09:00:00');
    const c = await w.content();
    await w.op.post(`/api/contents/${c}/purchase`, { mode: 'rent' });
    await w.op.post('/api/subscriptions', { plan: 'premium' });
    expect((await w.play(w.op, c)).body).toMatchObject({ startedRental: false, via: { kind: 'subscription' } });
  });
});

describe('同時視聴', () => {
  it('2 台まで。3 台目は 409。心拍が止まれば空く。同じ端末の再起動は置き換え。停止で空く', async () => {
    const w = await world('2026-11-09T09:00:00');
    const c = await w.content();
    await w.op.post(`/api/contents/${c}/purchase`, { mode: 'buy' });
    expect((await w.play(w.op, c, 'tv')).status).toBe(200);
    expect((await w.play(w.op, c, 'phone')).status).toBe(200);
    const third = await w.play(w.op, c, 'pc');
    expect(third.status).toBe(409);
    expect(third.body.error.details).toEqual({ active: ['phone', 'tv'] });
    expect((await w.play(w.op, c, 'tv', 's-tv-2')).status).toBe(200); // 同じ端末の再起動
    expect((await w.op.post('/api/playback/s-phone/stop')).body.stopped).toBe(1);
    expect((await w.play(w.op, c, 'pc')).status).toBe(200);
    w.clock.set('2026-11-09T09:01:01'); // 60 秒心拍なし
    expect((await w.play(w.op, c, 'tablet', 's-tablet')).status).toBe(200);
    expect((await w.play(w.op, c, 'tablet2', 's-tablet2')).status).toBe(200);
  });
  it('別のアカウントの視聴数とは数えない・権利も共有しない', async () => {
    const w = await world();
    const other = await w.viewer2();
    const c = await w.content();
    await w.op.post(`/api/contents/${c}/purchase`, { mode: 'buy' });
    expect((await w.play(other, c)).body.error.details).toEqual({ reason: 'no_grant' });
    expect((await other.get('/api/library')).body).toEqual([]);
  });
});
