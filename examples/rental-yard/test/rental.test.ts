import { describe, expect, it } from 'vitest';
import { world } from './helpers';
import { isClosed } from '../src/service';

describe('課金しない日', () => {
  it('日曜・祝日(11/3 文化の日)・年末年始(12/29〜1/3)', () => {
    expect(['2026-11-08', '2026-11-03', '2026-12-29', '2027-01-03', '2026-12-31'].every(isClosed)).toBe(true);
    expect(['2026-11-02', '2026-11-07', '2026-12-28', '2027-01-04'].some(isClosed)).toBe(false);
  });
});

describe('貸出', () => {
  it('在庫(総数 − 貸出中)を超える貸出は 409(足りない数を返す)。返却すると戻る', async () => {
    const w = await world('2026-11-20T10:00:00');
    const code = await w.item({ stock: 10 }); const c = await w.customer();
    const a = await w.lend(c, [{ code, qty: 7 }]);
    expect(a.status).toBe(201);
    const over = await w.lend(c, [{ code, qty: 4 }]);
    expect(over.status).toBe(409);
    expect(over.body.error.details.short).toEqual([{ code, requested: 4, available: 3 }]);
    await w.op.post(`/api/rentals/${a.body.id}/returns`, { code, qty: 5, returnedOn: '2026-11-10' });
    expect((await w.op.get(`/api/items/${code}/available`)).body.available).toBe(8);
    expect((await w.lend(c, [{ code, qty: 4 }])).status).toBe(201);
  });
  it('建材の重複・返却予定日が貸出日より前・未登録の建材・番号', async () => {
    const w = await world('2026-11-20T10:00:00');
    const code = await w.item(); const c = await w.customer();
    expect((await w.lend(c, [{ code, qty: 1 }, { code, qty: 1 }])).status).toBe(422);
    expect((await w.lend(c, [{ code, qty: 1 }], '2026-11-10', '2026-11-09')).status).toBe(422);
    expect((await w.lend(c, [{ code: 'NOPE', qty: 1 }])).status).toBe(422);
    expect((await w.lend(c, [{ code, qty: 1 }])).body.number).toBe('RT-202611-00001');
  });
});

describe('返却と料金', () => {
  it('日曜・祝日を除いた課金日数で、日額/週額/月額の最安 × 数量', async () => {
    const w = await world('2026-11-20T10:00:00');
    const code = await w.item(); const c = await w.customer();
    const r = (await w.lend(c, [{ code, qty: 10 }])).body;
    // 11/2(月)〜11/14(土): 13 日のうち 11/3(祝)と 11/8(日)を除いた 11 課金日 → 週額 + 日額 5 = 10000(週額 2 つも 10000)
    const g = await w.op.post(`/api/rentals/${r.id}/returns`, { code, qty: 10, returnedOn: '2026-11-14' });
    expect(g.body).toMatchObject({ billableDays: 11, rentalFee: 100000, overdue: 0, compensation: 0, total: 100000 });
  });
  it('一部返却: 返した分はその日までの料金、残りは貸出中。返却数が貸出中を超えると 422、全部返すと 409', async () => {
    const w = await world('2026-11-30T10:00:00');
    const code = await w.item(); const c = await w.customer();
    const r = (await w.lend(c, [{ code, qty: 10 }], '2026-11-02', '2026-11-30')).body;
    expect((await w.op.post(`/api/rentals/${r.id}/returns`, { code, qty: 4, returnedOn: '2026-11-06' })).body).toMatchObject({ billableDays: 4, rentalFee: 4 * 4000 });
    expect((await w.op.post(`/api/rentals/${r.id}/returns`, { code, qty: 7, returnedOn: '2026-11-10' })).body.error.details).toEqual({ outstanding: 6 });
    const st = (await w.op.get(`/api/rentals/${r.id}/statement?asOf=2026-11-20`)).body;
    expect(st.open).toMatchObject([{ code, qty: 6 }]);
    expect(st.charged).toBe(16000);
    expect(st.total).toBe(16000 + st.accrued);
    await w.op.post(`/api/rentals/${r.id}/returns`, { code, qty: 6, returnedOn: '2026-11-30' });
    expect((await w.op.post(`/api/rentals/${r.id}/returns`, { code, qty: 1, returnedOn: '2026-11-30' })).status).toBe(409);
  });
  it('返却予定日を過ぎた分は課金日だけ日額の 1.5 倍の延滞料', async () => {
    const w = await world('2026-11-25T10:00:00');
    const code = await w.item(); const c = await w.customer();
    const r = (await w.lend(c, [{ code, qty: 2 }])).body; // 予定 11/14
    const g = await w.op.post(`/api/rentals/${r.id}/returns`, { code, qty: 2, returnedOn: '2026-11-20' });
    // 延滞は 11/15(日)を除く 11/16〜11/20 の 5 日 × 1000 × 1.5 × 2 個
    expect(g.body).toMatchObject({ overdueDays: 5, overdue: 15000 });
    expect(g.body.total).toBe(g.body.rentalFee + 15000);
  });
  it('紛失は弁償額を請求し、在庫から外れて戻らない', async () => {
    const w = await world('2026-11-25T10:00:00');
    const code = await w.item({ stock: 10 }); const c = await w.customer();
    const r = (await w.lend(c, [{ code, qty: 3 }])).body;
    const g = await w.op.post(`/api/rentals/${r.id}/returns`, { code, qty: 1, returnedOn: '2026-11-06', lost: true });
    expect(g.body.compensation).toBe(3000);
    await w.op.post(`/api/rentals/${r.id}/returns`, { code, qty: 2, returnedOn: '2026-11-06' });
    expect((await w.op.get(`/api/items/${code}/available`)).body.available).toBe(9);
  });
  it('貸出日より前・未来の返却日は 422。明細 CSV', async () => {
    const w = await world('2026-11-25T10:00:00');
    const code = await w.item(); const c = await w.customer();
    const r = (await w.lend(c, [{ code, qty: 1 }])).body;
    expect((await w.op.post(`/api/rentals/${r.id}/returns`, { code, qty: 1, returnedOn: '2026-11-01' })).status).toBe(422);
    expect((await w.op.post(`/api/rentals/${r.id}/returns`, { code, qty: 1, returnedOn: '2026-11-26' })).status).toBe(422);
    expect((await w.op.get(`/api/rentals/${r.id}/statement.csv`)).body).toContain('貸出中(見込み),SCAF-1,1,');
    expect((await w.op.get('/api/rentals/not-an-id/statement')).status).toBe(404);
  });
});
