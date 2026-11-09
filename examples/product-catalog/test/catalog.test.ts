import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('提出と承認', () => {
  it('必須項目が未入力なら提出できない(422、足りない項目を返す)', async () => {
    const w = await world();
    const p = (await w.op.post('/api/products', { sku: 'WRAP-1', fields: w.full({ jan: '', description: null }) })).body;
    const r = await w.op.post(`/api/products/${p.id}/versions/1/submit`);
    expect(r.status).toBe(422);
    expect(r.body.error.details).toMatchObject({ missing: ['jan', 'description'], percent: 60 });
    await w.op.put(`/api/products/${p.id}/versions/1`, { fields: w.full() });
    expect((await w.op.post(`/api/products/${p.id}/versions/1/submit`)).body.status).toBe('submitted');
    expect((await w.op.put(`/api/products/${p.id}/versions/1`, { fields: w.full() })).status).toBe(409); // 提出後は編集できない
  });
  it('承認は管理者だけ・自分が作った版は承認できない(四つ目の目)・公開日時は未来', async () => {
    const w = await world('2026-11-09T10:00:00');
    const p = (await w.op.post('/api/products', { sku: 'WRAP-1', fields: w.full() })).body;
    await w.op.post(`/api/products/${p.id}/versions/1/submit`);
    expect((await w.op.post(`/api/products/${p.id}/versions/1/approve`, { publishAt: '2026-11-15T00:00:00+09:00' })).status).toBe(403);
    // 管理者が作った版は、その管理者自身では承認できない
    const own = (await w.admin.post('/api/products', { sku: 'OWN-1', fields: w.full() })).body;
    await w.admin.post(`/api/products/${own.id}/versions/1/submit`);
    expect((await w.admin.post(`/api/products/${own.id}/versions/1/approve`, { publishAt: '2026-11-15T00:00:00+09:00' })).status).toBe(403);
    expect((await w.admin.post(`/api/products/${p.id}/versions/1/approve`, { publishAt: '2026-11-08T00:00:00+09:00' })).status).toBe(422);
    expect((await w.admin.post(`/api/products/${p.id}/versions/1/approve`, { publishAt: '2026-11-15T00:00:00+09:00' })).body).toMatchObject({ status: 'approved', publishAt: '2026-11-15T00:00:00+09:00' });
    expect((await w.admin.post(`/api/products/${p.id}/versions/1/approve`, { publishAt: '2026-11-16T00:00:00+09:00' })).status).toBe(409);
  });
  it('差し戻すと下書きに戻り、編集して再提出できる', async () => {
    const w = await world();
    const p = (await w.op.post('/api/products', { sku: 'WRAP-1', fields: w.full() })).body;
    await w.op.post(`/api/products/${p.id}/versions/1/submit`);
    expect((await w.op.post(`/api/products/${p.id}/versions/1/reject`)).status).toBe(403);
    expect((await w.admin.post(`/api/products/${p.id}/versions/1/reject`)).body.status).toBe('draft');
    expect((await w.op.put(`/api/products/${p.id}/versions/1`, { fields: w.full({ price: 1300 }) })).body.fields.price).toBe(1300);
  });
});

describe('公開予約', () => {
  it('公開日時ちょうどから公開される。それまでは 404。版が置き換わる時刻も日時指定', async () => {
    const w = await world('2026-11-09T10:00:00');
    const p = await w.publish('WRAP-1', '2026-11-15T00:00:00+09:00');
    expect((await w.op.get(`/api/products/${p.id}`)).status).toBe(404);
    expect((await w.op.get(`/api/products/${p.id}?at=2026-11-14T23:59:59%2B09:00`)).status).toBe(404);
    expect((await w.op.get(`/api/products/${p.id}?at=2026-11-15T00:00:00%2B09:00`)).body).toMatchObject({ sku: 'WRAP-1', number: 1, fields: { price: 1200 } });
    // 版 2 を 12/1 から公開(価格改定)
    await w.op.post(`/api/products/${p.id}/versions`);
    await w.op.put(`/api/products/${p.id}/versions/2`, { fields: w.full({ price: 1500 }) });
    await w.op.post(`/api/products/${p.id}/versions/2/submit`);
    await w.admin.post(`/api/products/${p.id}/versions/2/approve`, { publishAt: '2026-12-01T00:00:00+09:00' });
    expect((await w.op.get(`/api/products/${p.id}?at=2026-11-30T23:59:59%2B09:00`)).body.fields.price).toBe(1200);
    expect((await w.op.get(`/api/products/${p.id}?at=2026-12-01T00:00:00%2B09:00`)).body.fields.price).toBe(1500);
    expect((await w.op.get(`/api/products/${p.id}/diff?from=1&to=2`)).body).toEqual({ added: [], removed: [], changed: [{ field: 'price', from: 1200, to: 1500 }] });
    expect((await w.op.get(`/api/products/${p.id}/timeline`)).body.timeline.map((t: any) => t.number)).toEqual([1, 2]);
  });
  it('編集中の版があれば新しい版を作れない。同じ公開日時の承認や、非公開が先の予約は拒否', async () => {
    const w = await world('2026-11-09T10:00:00');
    const p = await w.publish('WRAP-1', '2026-11-15T00:00:00+09:00');
    expect((await w.op.post(`/api/products/${p.id}/versions`)).status).toBe(201);
    expect((await w.op.post(`/api/products/${p.id}/versions`)).status).toBe(409);
    await w.op.post(`/api/products/${p.id}/versions/2/submit`);
    const same = await w.admin.post(`/api/products/${p.id}/versions/2/approve`, { publishAt: '2026-11-15T00:00:00+09:00' });
    expect(same.status).toBe(422);
    expect(same.body.error.details.issues[0].code).toBe('same_publish_time');
    const rev = await w.admin.post(`/api/products/${p.id}/versions/2/approve`, { publishAt: '2026-12-01T00:00:00+09:00', unpublishAt: '2026-11-20T00:00:00+09:00' });
    expect(rev.status).toBe(422);
    expect(rev.body.error.details.issues[0].code).toBe('unpublish_before_publish');
  });
  it('非公開日時を指定すると公開が途切れる(警告つきで承認)。公開中の版は管理者がすぐ非公開にできる', async () => {
    const w = await world('2026-11-09T10:00:00');
    const p = (await w.op.post('/api/products', { sku: 'WRAP-1', fields: w.full() })).body;
    await w.op.post(`/api/products/${p.id}/versions/1/submit`);
    const r = await w.admin.post(`/api/products/${p.id}/versions/1/approve`, { publishAt: '2026-11-10T00:00:00+09:00', unpublishAt: '2026-11-20T00:00:00+09:00' });
    expect(r.body.warnings).toHaveLength(1);
    w.clock.set('2026-11-12T10:00:00');
    expect((await w.op.get(`/api/products/${p.id}`)).status).toBe(200);
    expect((await w.op.post(`/api/products/${p.id}/unpublish`, {})).status).toBe(403);
    expect((await w.admin.post(`/api/products/${p.id}/unpublish`, { at: '2026-11-12T10:00:00+09:00' })).status).toBe(200);
    w.clock.set('2026-11-12T10:00:01');
    expect((await w.op.get(`/api/products/${p.id}`)).status).toBe(404);
    expect((await w.admin.post(`/api/products/${p.id}/unpublish`, {})).status).toBe(409);
  });
  it('カタログは指定の時点で公開中の商品だけ(CSV つき)。at はタイムゾーン付きの ISO 8601', async () => {
    const w = await world('2026-11-09T10:00:00');
    await w.publish('A-1', '2026-11-10T00:00:00+09:00'); await w.publish('B-1', '2026-11-20T00:00:00+09:00', w.full({ name: '食品用ラップ' }));
    w.clock.set('2026-11-12T10:00:00');
    expect((await w.op.get('/api/catalog')).body.map((x: any) => x.sku)).toEqual(['A-1']);
    expect((await w.op.get('/api/catalog?at=2026-11-21T00:00:00%2B09:00')).body.map((x: any) => x.sku)).toEqual(['A-1', 'B-1']);
    expect((await w.op.get('/api/catalog.csv?at=2026-11-21T00:00:00%2B09:00')).body).toContain('B-1,1,食品用ラップ');
    expect((await w.op.get('/api/catalog?at=2026-11-21T00:00:00')).status).toBe(422);
  });
});
