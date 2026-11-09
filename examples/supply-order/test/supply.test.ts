import { describe, expect, it } from 'vitest';
import { world } from './helpers';

// 水: 28 日間、毎日 10 本(ばらつきなし)。リードタイム 3 営業日、発注間隔 1 日 → 発注点 30、発注up-to 40、ロット 6
const steady = Array.from({ length: 28 }, () => 10);

describe('補充の提案', () => {
  it('在庫が発注点以下なら、ロット単位に切り上げて提案する', async () => {
    const w = await world('2026-11-09T09:00:00');
    const s = await w.supplier();
    await w.item(s, { onHand: 1000 });
    await w.feed('WATER-2L', steady);
    await w.op.put('/api/items/WATER-2L/stock', { onHand: 12 });
    const p = (await w.op.get('/api/proposals')).body[0];
    expect(p).toMatchObject({ sku: 'WATER-2L', status: 'order', reorderPoint: 30, orderUpTo: 40, position: 12, qty: 30, meanDaily: 10 }); // 28 → 6 の倍数で 30
    await w.op.put('/api/items/WATER-2L/stock', { onHand: 31 });
    expect((await w.op.get('/api/proposals')).body[0]).toMatchObject({ status: 'ok', qty: 0 });
  });
  it('実績が 14 日に満たない商品は提案しない。売れなかった日は 0 として数える', async () => {
    const w = await world('2026-11-09T09:00:00');
    const s = await w.supplier();
    await w.item(s, { onHand: 1000 });
    await w.feed('WATER-2L', [10, 10, 10, 10, 10]);
    expect((await w.op.get('/api/proposals')).body[0]).toEqual({ sku: 'WATER-2L', name: '天然水 2L', status: 'insufficient_history', days: 5 });
    // 14 日だけ売れて(各 10)、残り 14 日は記録なし = 0 → 平均 5
    await w.feed('WATER-2L', Array.from({ length: 14 }, () => 10));
    expect((await w.op.get('/api/proposals')).body[0].meanDaily).toBe(5);
  });
  it('発注済み(未入荷)を数える。発注して確定したあとは同じ提案を出さない', async () => {
    const w = await world('2026-11-09T09:00:00');
    const s = await w.supplier();
    await w.item(s, { onHand: 1000 });
    await w.feed('WATER-2L', steady);
    await w.op.put('/api/items/WATER-2L/stock', { onHand: 12 });
    const po = (await w.op.post('/api/purchase-orders', { supplierId: s, lines: [{ sku: 'WATER-2L', qty: 30 }] })).body;
    expect((await w.op.get('/api/proposals')).body[0].status).toBe('order'); // 下書きはまだ数えない
    await w.op.post(`/api/purchase-orders/${po.id}/place`);
    expect((await w.op.get('/api/proposals')).body[0]).toMatchObject({ status: 'ok', position: 42 });
    expect((await w.op.get('/api/items/WATER-2L/position')).body).toEqual({ sku: 'WATER-2L', onHand: 12, onOrder: 30 });
  });
  it('最大在庫とロットの制約で発注数が減る・提案 CSV', async () => {
    const w = await world('2026-11-09T09:00:00');
    const s = await w.supplier();
    await w.item(s, { onHand: 1000, maxStock: 30, moq: 12 });
    await w.feed('WATER-2L', steady);
    await w.op.put('/api/items/WATER-2L/stock', { onHand: 12 });
    expect((await w.op.get('/api/proposals')).body[0]).toMatchObject({ status: 'order', qty: 18, blockedBy: 'max_stock' }); // 30 − 12 = 18
    expect((await w.op.get('/api/proposals.csv')).body).toContain('WATER-2L,天然水 2L,order,18,12,30');
  });
});

describe('販売と棚卸', () => {
  it('同じ日の販売を送り直しても二重に引かない。手持ちを超える販売は 409', async () => {
    const w = await world('2026-11-09T09:00:00');
    const s = await w.supplier();
    await w.item(s, { onHand: 100 });
    await w.op.put('/api/items/WATER-2L/sales', { date: '2026-11-08', qty: 30 });
    expect((await w.op.put('/api/items/WATER-2L/sales', { date: '2026-11-08', qty: 30 })).body.onHand).toBe(70);
    expect((await w.op.put('/api/items/WATER-2L/sales', { date: '2026-11-08', qty: 20 })).body.onHand).toBe(80); // 訂正
    expect((await w.op.put('/api/items/WATER-2L/sales', { date: '2026-11-08', qty: 500 })).status).toBe(409);
    expect((await w.op.put('/api/items/WATER-2L/sales', { date: '2026-11-10', qty: 1 })).status).toBe(422);
  });
});

describe('発注と入荷', () => {
  it('ロットの倍数・MOQ を満たさない発注、別の仕入先の商品、重複は 422', async () => {
    const w = await world();
    const s = await w.supplier(); const other = await w.supplier();
    await w.item(s, { moq: 12 });
    const post = (supplierId: number, lines: any[]) => w.op.post('/api/purchase-orders', { supplierId, lines });
    expect((await post(s, [{ sku: 'WATER-2L', qty: 10 }])).status).toBe(422); // 6 の倍数でない
    expect((await post(s, [{ sku: 'WATER-2L', qty: 6 }])).status).toBe(422); // MOQ 12 未満
    expect((await post(other, [{ sku: 'WATER-2L', qty: 12 }])).status).toBe(422);
    expect((await post(s, [{ sku: 'WATER-2L', qty: 12 }, { sku: 'WATER-2L', qty: 12 }])).status).toBe(422);
    expect((await post(s, [{ sku: 'WATER-2L', qty: 12 }])).body.number).toBe('PO-202611-0001');
  });
  it('入荷予定日: 締め時刻前は当日起点、過ぎたら翌営業日、休業日は次の営業日から。祝日をまたぐ', async () => {
    const w = await world('2026-11-09T13:59:00'); // 月曜 14 時前
    const s = await w.supplier(3, 14);
    await w.item(s);
    const place = async () => { const po = (await w.op.post('/api/purchase-orders', { supplierId: s, lines: [{ sku: 'WATER-2L', qty: 6 }] })).body; return (await w.op.post(`/api/purchase-orders/${po.id}/place`)).body.eta; };
    expect(await place()).toBe('2026-11-12'); // 月 + 3 営業日 = 木
    w.clock.set('2026-11-09T14:00:00');
    expect(await place()).toBe('2026-11-13'); // 締め後は火から数えて金
    w.clock.set('2026-11-21T10:00:00'); // 土曜 → 月(23 日は勤労感謝の日で休み) → 24 日火から 3 営業日
    expect(await place()).toBe('2026-11-27');
  });
  it('入荷: 同じ納品書は二重に取り込まない。発注数を超える入荷は 422。分納→完了', async () => {
    const w = await world('2026-11-09T09:00:00');
    const s = await w.supplier();
    await w.item(s);
    const po = (await w.op.post('/api/purchase-orders', { supplierId: s, lines: [{ sku: 'WATER-2L', qty: 12 }] })).body;
    expect((await w.op.post(`/api/purchase-orders/${po.id}/receive`, { receiptNo: 'D-1', lines: [{ sku: 'WATER-2L', qty: 6 }] })).status).toBe(409); // まだ確定していない
    await w.op.post(`/api/purchase-orders/${po.id}/place`);
    expect((await w.op.post(`/api/purchase-orders/${po.id}/receive`, { receiptNo: 'D-1', lines: [{ sku: 'WATER-2L', qty: 6 }] })).body.status).toBe('partial');
    expect((await w.op.post(`/api/purchase-orders/${po.id}/receive`, { receiptNo: 'D-1', lines: [{ sku: 'WATER-2L', qty: 6 }] })).status).toBe(409);
    const over = await w.op.post(`/api/purchase-orders/${po.id}/receive`, { receiptNo: 'D-2', lines: [{ sku: 'WATER-2L', qty: 12 }] });
    expect(over.status).toBe(422);
    expect(over.body.error.details).toEqual({ remaining: 6 });
    expect((await w.op.post(`/api/purchase-orders/${po.id}/receive`, { receiptNo: 'D-2', lines: [{ sku: 'WATER-2L', qty: 6 }] })).body.status).toBe('received');
    expect((await w.op.get('/api/items/WATER-2L/position')).body).toEqual({ sku: 'WATER-2L', onHand: 12, onOrder: 0 });
    expect((await w.op.post(`/api/purchase-orders/${po.id}/cancel`)).status).toBe(409);
  });
});
