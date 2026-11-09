import { describe, expect, it } from 'vitest';
import { world } from './helpers';

const lotsOf = (r: any) => r.body.allocations.map((a: any) => `${a.expiresOn}:${a.qty}`);

describe('引当', () => {
  it('賞味期限の早い順。1/3 ルールの出荷先には残り 120 日未満を出さず、卸には出す', async () => {
    const w = await world();
    await w.receive('L-NEAR', 50, '2027-02-01'); // 出荷日 11/10 から 83 日
    await w.receive('L-FAR', 100, '2027-05-01', 'B-02-01');
    const dc = await w.order(1, [{ sku: 'TEA-500', qty: 30 }]);
    expect(lotsOf(await w.op.post(`/api/orders/${dc.id}/allocate`))).toEqual(['2027-05-01:30']);
    const ws = await w.order(2, [{ sku: 'TEA-500', qty: 30 }]);
    expect(lotsOf(await w.op.post(`/api/orders/${ws.id}/allocate`))).toEqual(['2027-02-01:30']);
    expect((await w.op.get('/api/stock/TEA-500')).body).toMatchObject({ onHand: 150, allocated: 60, available: 90 });
  });
  it('足りなければ何も引き当てず 409。不足数と除外の理由を返す', async () => {
    const w = await world();
    await w.receive('L-OLD', 20, '2026-11-09'); // 出荷日 11/10 には期限切れ
    await w.receive('L-NEAR', 20, '2027-01-15');
    await w.receive('L-FAR', 10, '2027-05-01');
    await w.receive('C-1', 500, undefined, 'C-01-01', 'CUP-01');
    const o = await w.order(1, [{ sku: 'CUP-01', qty: 100 }, { sku: 'TEA-500', qty: 15 }]);
    const r = await w.op.post(`/api/orders/${o.id}/allocate`);
    expect(r.status).toBe(409);
    expect(r.body.error.details.shortages).toEqual([{ lineId: '2', sku: 'TEA-500', requested: 15, allocated: 10, short: 5, excluded: [
      { lotId: expect.any(String), reason: 'expired', qty: 20 }, { lotId: expect.any(String), reason: 'shelf_life', qty: 20 },
    ] }]);
    expect((await w.op.get('/api/stock/CUP-01')).body.allocated).toBe(0); // 紙コップも引き当てていない
  });
  it('同じ出荷先へ前回より古い賞味期限を出さない(日付の逆転防止)', async () => {
    const w = await world();
    await w.receive('L-A', 10, '2027-05-01');
    await w.receive('L-B', 10, '2027-06-01');
    const first = await w.order(1, [{ sku: 'TEA-500', qty: 10 }]);
    // 先に新しい期限のロットだけで出荷した(古い方は別の出荷先に引き当て済みだった想定)
    const other = await w.order(2, [{ sku: 'TEA-500', qty: 10 }]);
    await w.op.post(`/api/orders/${other.id}/allocate`); // 2027-05-01 を卸へ
    await w.op.post(`/api/orders/${first.id}/allocate`); // 2027-06-01 を DC へ
    await w.op.post(`/api/orders/${first.id}/ship`);
    await w.op.post(`/api/orders/${other.id}/cancel`); // 卸の注文が取り消され、2027-05-01 が戻る
    const next = await w.order(1, [{ sku: 'TEA-500', qty: 5 }]);
    const r = await w.op.post(`/api/orders/${next.id}/allocate`);
    expect(r.status).toBe(409);
    expect(r.body.error.details.shortages[0].excluded[0].reason).toBe('older_than_last');
    const ws = await w.order(2, [{ sku: 'TEA-500', qty: 5 }]);
    expect(lotsOf(await w.op.post(`/api/orders/${ws.id}/allocate`))).toEqual(['2027-05-01:5']); // 卸には出せる
  });
  it('1 ロットで足りるなら分けない。足りなければ期限の早い順にまたぐ', async () => {
    const w = await world();
    await w.receive('L-1', 5, '2027-04-01');
    await w.receive('L-2', 50, '2027-05-01');
    expect(lotsOf(await w.op.post(`/api/orders/${(await w.order(2, [{ sku: 'TEA-500', qty: 10 }])).id}/allocate`))).toEqual(['2027-05-01:10']);
    expect(lotsOf(await w.op.post(`/api/orders/${(await w.order(2, [{ sku: 'TEA-500', qty: 44 }])).id}/allocate`))).toEqual(['2027-04-01:5', '2027-05-01:39']);
  });
  it('二重の引当・出荷後の取消は 409。引当の解除で在庫が戻る', async () => {
    const w = await world();
    await w.receive('L-1', 10, '2027-05-01');
    const o = await w.order(1, [{ sku: 'TEA-500', qty: 10 }]);
    await w.op.post(`/api/orders/${o.id}/allocate`);
    expect((await w.op.post(`/api/orders/${o.id}/allocate`)).status).toBe(409);
    await w.op.post(`/api/orders/${o.id}/deallocate`);
    expect((await w.op.get('/api/stock/TEA-500')).body.allocated).toBe(0);
    await w.op.post(`/api/orders/${o.id}/allocate`);
    expect((await w.op.post(`/api/orders/${o.id}/ship`)).body).toEqual({ status: 'shipped', shippedQty: 10 });
    expect((await w.op.post(`/api/orders/${o.id}/cancel`)).status).toBe(409);
    expect((await w.op.get('/api/stock/TEA-500')).body).toMatchObject({ onHand: 0, allocated: 0 });
  });
});

describe('入荷・ピッキング・在庫', () => {
  it('ピッキングリストはロケーションの自然順(A-2 → A-10)', async () => {
    const w = await world();
    await w.receive('L-1', 5, '2027-04-01', 'A-10-01');
    await w.receive('L-2', 5, '2027-04-02', 'A-2-03');
    await w.receive('C-1', 5, undefined, 'B-1-01', 'CUP-01');
    const o = await w.order(2, [{ sku: 'TEA-500', qty: 8 }, { sku: 'CUP-01', qty: 2 }]);
    await w.op.post(`/api/orders/${o.id}/allocate`);
    const csv = (await w.op.get(`/api/orders/${o.id}/picking-list.csv`)).body as string;
    expect(csv.replace(/^﻿/, '').trim().split('\r\n').slice(1).map((l) => l.split(',')[0])).toEqual(['A-2-03', 'A-10-01', 'B-1-01']);
  });
  it('賞味期限管理の商品は期限が必須。同じロットで期限が違えば 409。期限切れは在庫で分けて表示', async () => {
    const w = await world();
    expect((await w.op.post('/api/receipts', { sku: 'TEA-500', lotNo: 'X', location: 'A-01-01', qty: 1 })).status).toBe(422);
    await w.receive('L-1', 5, '2026-11-20');
    expect((await w.op.post('/api/receipts', { sku: 'TEA-500', lotNo: 'L-1', location: 'A-01-01', qty: 1, expiresOn: '2026-11-21' })).status).toBe(409);
    await w.receive('L-1', 3, '2026-11-20');
    w.clock.set('2026-11-21T09:00:00');
    expect((await w.op.get('/api/stock/TEA-500')).body).toMatchObject({ onHand: 8, expired: 8, available: 0 });
    expect((await w.op.post('/api/receipts', { sku: 'NOPE', lotNo: 'X', location: 'A-01-01', qty: 1 })).status).toBe(422);
  });
});
