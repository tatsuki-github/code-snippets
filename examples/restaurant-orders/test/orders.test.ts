import { describe, expect, it } from 'vitest';
import { world } from './helpers';

async function setup(service = 'dine_in') {
  const w = await world();
  const ramen = await w.item('ラーメン', 800); const gyoza = await w.item('餃子', 400); const beer = await w.item('ビール', 600, 'drink', true); const bento = await w.item('弁当', 333);
  const t = await w.table();
  const visit = await w.visit(t, 3, service);
  return { w, ramen, gyoza, beer, bento, t, visit };
}
const serveAll = async (w: Awaited<ReturnType<typeof world>>, lineIds: number[]) => { for (const id of lineIds) expect((await w.wt.put(`/api/lines/${id}`, { event: 'serve' })).status).toBe(200); };

describe('会計(税率)', () => {
  it('店内は一律 10%。税抜の合計に税率をかけて端数は切り捨て', async () => {
    const { w, ramen, beer, visit } = await setup();
    await w.order(visit, [{ menuItemId: ramen, qty: 2 }, { menuItemId: beer, qty: 1 }]);
    const b = (await w.wt.get(`/api/visits/${visit}/bill`)).body;
    expect(b).toMatchObject({ subtotal: 2200, tax: 220, total: 2420, pendingLines: 3 - 1 }); // 明細は 2 行(ラーメン・ビール)
    expect(b.byRate).toEqual([{ rate: 10, subtotal: 2200, tax: 220, total: 2420 }]);
  });
  it('テイクアウトは飲食料品が 8%、酒類は 10%。端数は税率ごとの合計に対して切り捨て', async () => {
    const { w, ramen, gyoza, beer, bento, visit } = await setup('takeout');
    await w.order(visit, [{ menuItemId: ramen, qty: 1 }, { menuItemId: gyoza, qty: 1 }, { menuItemId: beer, qty: 1 }]);
    const b = (await w.wt.get(`/api/visits/${visit}/bill`)).body;
    expect(b.byRate).toEqual([{ rate: 10, subtotal: 600, tax: 60, total: 660 }, { rate: 8, subtotal: 1200, tax: 96, total: 1296 }]);
    expect(b.total).toBe(1956);
    await w.order(visit, [{ menuItemId: bento, qty: 3 }]); // 999 円の 8% = 79.92 → 79
    expect((await w.wt.get(`/api/visits/${visit}/bill`)).body.byRate.find((r: any) => r.rate === 8)).toMatchObject({ subtotal: 2199, tax: 175 }); // 2199 × 8% = 175.92 → 175
  });
  it('取り消した明細は会計に含めない。メニューの価格を変えても、注文済みの明細の単価は変わらない', async () => {
    const { w, ramen, gyoza, visit } = await setup();
    const ids = (await w.order(visit, [{ menuItemId: ramen, qty: 1 }, { menuItemId: gyoza, qty: 1 }])).body.lineIds as number[];
    await w.wt.put(`/api/lines/${ids[1]}`, { event: 'cancel' });
    await w.mgr.put(`/api/menu/${ramen}`, { priceExcl: 900 });
    expect((await w.wt.get(`/api/visits/${visit}/bill`)).body).toMatchObject({ subtotal: 800, total: 880 });
    expect((await w.mgr.put(`/api/menu/${gyoza}`, { active: false })).status).toBe(200);
    expect((await w.order(visit, [{ menuItemId: gyoza, qty: 1 }])).status).toBe(422); // 提供停止のメニュー
  });
});

describe('注文と厨房', () => {
  it('同じ Idempotency-Key の再送は二重に注文しない。中身が違えば 422', async () => {
    const { w, ramen, gyoza, visit } = await setup();
    const h = { 'idempotency-key': 'hand-001' };
    const a = await w.order(visit, [{ menuItemId: ramen, qty: 1 }], h);
    const b = await w.order(visit, [{ menuItemId: ramen, qty: 1 }], h);
    expect(a.body).toMatchObject({ replayed: false }); expect(b.body).toMatchObject({ replayed: true, lineIds: a.body.lineIds });
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM order_lines').get() as any).n).toBe(1);
    expect((await w.order(visit, [{ menuItemId: gyoza, qty: 1 }], h)).status).toBe(422);
    // キーなしは別の注文として扱う
    await w.order(visit, [{ menuItemId: ramen, qty: 1 }]);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM order_lines').get() as any).n).toBe(2);
  });
  it('厨房の画面は未提供の明細を古い順に、持ち場ごとに出す。提供済みは消える', async () => {
    const { w, ramen, gyoza, beer, visit } = await setup();
    w.clock.set('2026-11-09T18:00:00'); const first = (await w.order(visit, [{ menuItemId: ramen, qty: 1 }, { menuItemId: beer, qty: 2 }])).body.lineIds;
    w.clock.set('2026-11-09T18:05:00'); const second = (await w.order(visit, [{ menuItemId: gyoza, qty: 1 }])).body.lineIds;
    expect((await w.wt.get('/api/kitchen?station=kitchen')).body.map((l: any) => l.name)).toEqual(['ラーメン', '餃子']);
    expect((await w.wt.get('/api/kitchen?station=drink')).body.map((l: any) => [l.name, l.qty])).toEqual([['ビール', 2]]);
    await w.wt.put(`/api/lines/${first[0]}`, { event: 'start' });
    expect((await w.wt.get('/api/kitchen')).body[0]).toMatchObject({ name: 'ラーメン', status: 'cooking', table: 'T1' });
    await serveAll(w, [first[0], second[0]]);
    expect((await w.wt.get('/api/kitchen')).body).toEqual([]);
    expect((await w.wt.get('/api/kitchen?station=bar')).status).toBe(422);
  });
  it('調理中の取り消しは管理者だけ。提供済み・取消済みの明細は動かせない', async () => {
    const { w, ramen, visit } = await setup();
    const [id] = (await w.order(visit, [{ menuItemId: ramen, qty: 1 }])).body.lineIds as number[];
    await w.wt.put(`/api/lines/${id}`, { event: 'start' });
    expect((await w.wt.put(`/api/lines/${id}`, { event: 'cancel' })).status).toBe(403);
    expect((await w.mgr.put(`/api/lines/${id}`, { event: 'cancel' })).body.status).toBe('cancelled');
    expect((await w.mgr.put(`/api/lines/${id}`, { event: 'serve' })).status).toBe(409);
    expect((await w.wt.put(`/api/lines/${id}`, { event: 'fly' })).status).toBe(422);
    expect((await w.wt.put('/api/lines/9999', { event: 'serve' })).status).toBe(404);
    const log = w.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE table_name = 'order_lines'").get() as any;
    expect(log.n).toBe(2); // start と cancel
  });
});

describe('割り勘', () => {
  it('均等: 端数は先頭から。幹事が差額を持つと、他の人は 100 円単位で集金できて合計が総額と一致する', async () => {
    const { w, ramen, beer, visit } = await setup();
    await w.order(visit, [{ menuItemId: ramen, qty: 2 }, { menuItemId: beer, qty: 1 }]); // 合計 2420
    const r = (await w.wt.post(`/api/visits/${visit}/split`, { mode: 'even', people: ['A', 'B', 'C'] })).body;
    expect(r.people.map((p: any) => p.share)).toEqual([807, 807, 806]);
    const d = (await w.wt.post(`/api/visits/${visit}/split`, { mode: 'even', people: ['A', 'B', 'C'], unit: 100, payer: 'A' })).body;
    expect(d.people.map((p: any) => p.collect)).toEqual([620, 900, 900]);
    expect(d.surplus).toBe(0);
    const up = (await w.wt.post(`/api/visits/${visit}/split`, { mode: 'even', people: ['A', 'B', 'C'], unit: 100 })).body;
    expect(up).toMatchObject({ surplus: 280 }); // 900 × 3 − 2420
  });
  it('品目ごと: 税率ごとの税込合計を明細へ配ってから、食べた人で割る(店内)', async () => {
    const { w, ramen, beer, visit } = await setup();
    const ids = (await w.order(visit, [{ menuItemId: ramen, qty: 2 }, { menuItemId: beer, qty: 1 }])).body.lineIds as number[];
    const r = (await w.wt.post(`/api/visits/${visit}/split`, { mode: 'items', people: ['A', 'B'], items: [{ lineId: ids[0], eaters: ['A', 'B'] }, { lineId: ids[1], eaters: ['A'] }] })).body;
    expect(r.people.map((p: any) => [p.name, p.share])).toEqual([['A', 1540], ['B', 880]]); // ラーメン 1760 を 2 人で 880、ビール 660 は A
  });
  it('品目ごと(テイクアウト): 8% と 10% の明細で、各人の合計が総額 1956 と一致', async () => {
    const { w, ramen, gyoza, beer, visit } = await setup('takeout');
    const ids = (await w.order(visit, [{ menuItemId: ramen, qty: 1 }, { menuItemId: gyoza, qty: 1 }, { menuItemId: beer, qty: 1 }])).body.lineIds as number[];
    const r = (await w.wt.post(`/api/visits/${visit}/split`, { mode: 'items', people: ['A', 'B'], items: [{ lineId: ids[0], eaters: ['A'] }, { lineId: ids[1], eaters: ['B'] }] })).body;
    expect(r.people.map((p: any) => p.share)).toEqual([864 + 330, 432 + 330]);
    expect(r.people.reduce((s: number, p: any) => s + p.share, 0)).toBe(r.total);
  });
  it('重みつき・入力の誤りは 422', async () => {
    const { w, ramen, visit } = await setup();
    await w.order(visit, [{ menuItemId: ramen, qty: 3 }]); // 2400 + 240 = 2640
    expect((await w.wt.post(`/api/visits/${visit}/split`, { mode: 'weighted', people: ['部長', '課長', '新人'], weights: [3, 2, 1] })).body.people.map((p: any) => p.share)).toEqual([1320, 880, 440]);
    expect((await w.wt.post(`/api/visits/${visit}/split`, { mode: 'weighted', people: ['A', 'B'], weights: [1] })).status).toBe(422);
    expect((await w.wt.post(`/api/visits/${visit}/split`, { mode: 'even', people: ['A', 'A'] })).status).toBe(422);
    expect((await w.wt.post(`/api/visits/${visit}/split`, { mode: 'even', people: ['A', 'B'], payer: 'Z' })).status).toBe(422);
    expect((await w.wt.post(`/api/visits/${visit}/split`, { mode: 'items', people: ['A'], items: [{ lineId: 9999 }] })).status).toBe(422);
    expect((await w.wt.post(`/api/visits/${visit}/split`, { mode: 'items', people: ['A'], items: [{ lineId: 1, eaters: ['Z'] }] })).status).toBe(422);
  });
});

describe('支払い', () => {
  it('Idempotency-Key 必須。未提供の注文があれば 409、金額違いは 422、成功すると席が空く。同じキーの再送は二重にならない', async () => {
    const { w, ramen, t, visit } = await setup();
    const [id] = (await w.order(visit, [{ menuItemId: ramen, qty: 1 }])).body.lineIds as number[]; // 880
    const h = { 'idempotency-key': 'pay-1' };
    expect((await w.wt.post(`/api/visits/${visit}/pay`, { method: 'cash', amount: 880 })).status).toBe(422);
    expect((await w.wt.post(`/api/visits/${visit}/pay`, { method: 'cash', amount: 880 }, h)).status).toBe(409);
    await serveAll(w, [id!]);
    expect((await w.wt.post(`/api/visits/${visit}/pay`, { method: 'cash', amount: 800 }, { 'idempotency-key': 'pay-0' })).status).toBe(422);
    const ok = await w.wt.post(`/api/visits/${visit}/pay`, { method: 'card', amount: 880 }, h);
    expect(ok.body).toMatchObject({ paid: 880, replayed: false });
    expect((await w.wt.post(`/api/visits/${visit}/pay`, { method: 'card', amount: 880 }, h)).body).toMatchObject({ replayed: true });
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM payments').get() as any).n).toBe(1);
    expect((await w.wt.post(`/api/visits/${visit}/pay`, { method: 'card', amount: 880 }, { 'idempotency-key': 'pay-2' })).status).toBe(409); // 会計済み
    expect((await w.order(visit, [{ menuItemId: ramen, qty: 1 }])).status).toBe(409);
    expect((await w.wt.post('/api/visits', { tableId: t, guests: 2 })).status).toBe(201); // 席が空いた
  });
  it('使用中の席は開けない。人数が席数の 2 倍を超えるのは 422。取消は管理者のみで、未提供の明細も取り消す', async () => {
    const { w, ramen, t, visit } = await setup();
    expect((await w.wt.post('/api/visits', { tableId: t, guests: 2 })).status).toBe(409);
    expect((await w.wt.post('/api/visits', { tableId: await w.table('T2', 2), guests: 5 })).status).toBe(422);
    await w.order(visit, [{ menuItemId: ramen, qty: 1 }]);
    expect((await w.wt.post(`/api/visits/${visit}/void`, {})).status).toBe(403);
    expect((await w.mgr.post(`/api/visits/${visit}/void`, {})).status).toBe(200);
    expect(w.db.prepare("SELECT status FROM order_lines").get()).toMatchObject({ status: 'cancelled' });
    expect((await w.wt.get('/api/kitchen')).body).toEqual([]);
    expect((await w.wt.get('/api/visits/9999/bill')).status).toBe(404);
    expect((await w.wt.post('/api/menu', { name: 'x', priceExcl: 1, station: 'kitchen' })).status).toBe(403);
  });
});
