import { describe, expect, it } from 'vitest';
import { jpegWithGps, world } from './helpers';
import { readJpegExif } from '../src/lib/imageMeta';

describe('入園と進級', () => {
  it('4/1 時点のクラス年齢で自動的にクラスへ。4/1 生まれは上のクラス(早生まれ)', async () => {
    const w = await world();
    await w.classes(2026);
    expect(await w.child('はると', '2021-04-01')).toMatchObject({ classAge: 5, className: 'らいおん2026' });
    expect(await w.child('ゆい', '2021-04-02')).toMatchObject({ classAge: 4, className: 'ぞう2026' });
    expect(await w.child('そら', '2026-06-10')).toMatchObject({ classAge: 0, className: 'ひよこ2026' }); // 年度の途中で生まれた子は 0 歳児
    const old = await w.teacher.post('/api/children', { name: 'たける', birthDate: '2020-04-01' });
    expect(old.status).toBe(422); // 2026 年度は 6 歳(小学 1 年)
    expect((await w.teacher.post('/api/children', { name: 'x', birthDate: '2026-11-10' })).status).toBe(422); // 未来
    expect((await w.teacher.post('/api/children', { name: 'x', birthDate: '2025-02-29' })).status).toBe(422); // 実在しない日
  });
  it('進級: 新年度のクラスへ 1 つ上がり、5 歳児は卒園。2 回実行しても同じ。退園した子は進級しない', async () => {
    const w = await world();
    await w.classes(2026);
    const a = await w.child('はると', '2021-04-01'), b = await w.child('ゆい', '2021-04-02'), c = await w.child('そら', '2025-12-01');
    w.db.prepare("UPDATE children SET withdrawn_on = '2027-03-31' WHERE id = ?").run(c.id);
    const missing = await w.admin.post('/api/years/2027/promote');
    expect(missing.status).toBe(422);
    expect(missing.body.error.details).toEqual({ missing: ['5歳児'] });
    await w.classes(2027);
    expect((await w.admin.post('/api/years/2027/promote')).body).toEqual({ fiscalYear: 2027, promoted: 1, graduated: 1 });
    expect((await w.admin.post('/api/years/2027/promote')).body.promoted).toBe(0);
    const e = (id: number) => w.db.prepare('SELECT c.name FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.child_id = ? AND e.fiscal_year = 2027').get(id);
    expect([e(a.id), e(b.id), e(c.id)]).toEqual([undefined, { name: 'らいおん2027' }, undefined]);
    expect((await w.teacher.post('/api/years/2027/promote')).status).toBe(403);
  });
});

describe('おたより', () => {
  it('宛先クラスの保護者だけが見られ、公開日時より前は見えない。既読の状況で未読の保護者が分かる', async () => {
    const w = await world();
    const ids = await w.classes(2026);
    const a = await w.child('はると', '2021-04-01'), b = await w.child('ゆい', '2021-04-02');
    const ga = await w.guardian('ga@x.example.com', a.id), gb = await w.guardian('gb@x.example.com', b.id), gab = await w.guardian('gab@x.example.com', a.id, b.id);
    const n = (await w.teacher.post('/api/notices', { title: '年長の遠足', body: '持ち物…', classIds: [ids[5]], publishAt: '2026-11-09T12:00:00+09:00' })).body;
    const all = (await w.teacher.post('/api/notices', { title: '園全体: 発表会', body: '…', publishAt: '2026-11-09T09:00:00+09:00' })).body;
    expect((await ga.get('/api/notices')).body.notices.map((x: any) => x.title)).toEqual(['園全体: 発表会']); // 遠足はまだ公開前
    w.clock.set('2026-11-09T12:00:00');
    expect((await ga.get('/api/notices')).body.notices.map((x: any) => x.title)).toEqual(['年長の遠足', '園全体: 発表会']);
    expect((await gb.get('/api/notices')).body.notices.map((x: any) => x.title)).toEqual(['園全体: 発表会']);
    expect((await gb.get(`/api/notices/${n.id}`)).status).toBe(404);
    await ga.get(`/api/notices/${n.id}`);
    expect((await w.teacher.get(`/api/notices/${n.id}/reads`)).body).toEqual({ total: 2, read: 1, unread: ['gab@x.example.com'] });
    expect((await w.teacher.get(`/api/notices/${all.id}/reads`)).body.total).toBe(3);
    expect((await ga.get('/api/notices')).body.notices[0].read).toBe(true);
    expect((await ga.get(`/api/notices/${n.id}/reads`)).status).toBe(403);
    expect((await gab.get('/api/notices')).body.notices).toHaveLength(2);
  });
  it('宛先は同じ年度のクラスだけ。公開日時は時差つき', async () => {
    const w = await world();
    const y26 = await w.classes(2026), y27 = await w.classes(2027);
    expect((await w.teacher.post('/api/notices', { title: 'x', body: 'x', classIds: [y26[0], y27[1]], publishAt: '2026-11-09T12:00:00+09:00' })).status).toBe(422);
    expect((await w.teacher.post('/api/notices', { title: 'x', body: 'x', publishAt: '2026-11-09T12:00:00' })).status).toBe(422);
  });
});

describe('アルバムと写真販売', () => {
  const setup = async () => {
    const w = await world();
    await w.classes(2026);
    const a = await w.child('はると', '2021-04-01'), b = await w.child('ゆい', '2021-04-02');
    const ga = await w.guardian('ga@x.example.com', a.id), gb = await w.guardian('gb@x.example.com', b.id);
    const album = (await w.teacher.post('/api/albums', { title: '運動会', saleFrom: '2026-11-01', saleTo: '2026-11-15' })).body.id;
    const up = (children: string, bytes = jpegWithGps(), type = 'image/jpeg') => w.teacher.request('POST', `/api/albums/${album}/photos?children=${children}`, bytes, { 'content-type': type });
    return { w, a, b, ga, gb, album, up };
  };
  it('撮影場所(GPS)を除いて保存。保護者は自分の子どもが写った写真だけ見られる', async () => {
    const { w, a, b, ga, gb, album, up } = await setup();
    const p1 = (await up(`${a.id}`)).body.id, p2 = (await up(`${a.id},${b.id}`)).body.id, p3 = (await up(`${b.id}`)).body.id;
    expect((await ga.get(`/api/albums/${album}/photos`)).body.photos.map((p: any) => p.id)).toEqual([p1, p2]);
    expect((await gb.get(`/api/albums/${album}/photos`)).body.photos.map((p: any) => p.id)).toEqual([p2, p3]);
    expect((await ga.get(`/api/photos/${p3}`)).status).toBe(404);
    const img = await ga.get(`/api/photos/${p1}`);
    const bytes = new Uint8Array(await img.raw.arrayBuffer());
    expect(readJpegExif(bytes)).toEqual({ orientation: 6, hasGps: false });
    expect(img.headers.get('cache-control')).toBe('private, no-store');
    expect((await w.teacher.get(`/api/albums/${album}/photos`)).body.photos).toHaveLength(3);
  });
  it('画像でないもの・巨大な画素数・子どもの指定なしは登録できない', async () => {
    const { a, up } = await setup();
    expect((await up(`${a.id}`, new TextEncoder().encode('<svg/>'), 'image/svg+xml')).status).toBe(415);
    expect((await up(`${a.id}`, new TextEncoder().encode('GIF89a......'))).status).toBe(422);
    expect((await up(`${a.id}`, jpegWithGps({ w: 60000, h: 60000 }))).status).toBe(422);
    expect((await up('')).status).toBe(422);
  });
  it('注文: 価格はサーバーの表で計算。見られない写真・販売期間外・データの複数枚は 422', async () => {
    const { w, a, b, ga, up } = await setup();
    const p1 = (await up(`${a.id}`)).body.id, p3 = (await up(`${b.id}`)).body.id;
    const r = await ga.post('/api/orders', { items: [{ photoId: p1, size: 'L', qty: 3 }, { photoId: p1, size: 'data', qty: 1, price: 0 }] });
    expect(r.body).toEqual({ number: 'ORD-202611-0001', total: 150 * 3 + 300 });
    expect((await ga.post('/api/orders', { items: [{ photoId: p3, size: 'L', qty: 1 }] })).status).toBe(422);
    expect((await ga.post('/api/orders', { items: [{ photoId: p1, size: 'data', qty: 2 }] })).status).toBe(422);
    expect((await ga.post('/api/orders', { items: [{ photoId: p1, size: 'A4', qty: 1 }] })).status).toBe(422);
    w.clock.set('2026-11-16T00:00:00');
    expect((await ga.post('/api/orders', { items: [{ photoId: p1, size: 'L', qty: 1 }] })).body.error.message).toContain('販売期間外');
    expect((await w.teacher.post('/api/orders', { items: [{ photoId: p1, size: 'L', qty: 1 }] })).status).toBe(403);
  });
});
