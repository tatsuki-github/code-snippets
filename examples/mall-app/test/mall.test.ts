import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('駐車料金とお買い上げの無料時間', () => {
  it('買い物なし: 10:00〜12:10 は 30 分 300 円 × 5 単位。15 分以内は無料', async () => {
    const w = await world();
    await w.staff.post('/api/parking/entries', { ticketNo: 'P-0001' });
    await w.staff.post('/api/parking/entries', { ticketNo: 'P-0002' });
    w.clock.set('2026-11-09T10:15:00');
    expect((await w.exit('P-0002')).body.fee).toBe(0);
    w.clock.set('2026-11-09T12:10:00');
    expect((await w.exit('P-0001')).body).toMatchObject({ stayMin: 130, freeMin: 0, fee: 1500 });
  });
  it('駐車中のお買い上げ合計 5,000 円以上で 3 時間無料。入庫前・他の会員のレシートは数えない', async () => {
    const w = await world();
    const m = await w.member('m1@x.example.com');
    const other = await w.member('m2@x.example.com');
    await w.staff.post('/api/parking/entries', { ticketNo: 'P-0001' });
    await m.c.post('/api/parking/P-0001/link');
    w.clock.set('2026-11-09T11:00:00');
    await w.receipt(m.id, 1, 'R-1', 3000, '2026-11-09T09:30:00'); // 入庫前
    await w.receipt(m.id, 1, 'R-2', 3000, '2026-11-09T10:30:00');
    await w.receipt(other.id, 2, 'R-3', 9000, '2026-11-09T10:40:00');
    expect((await m.c.get('/api/parking/P-0001/quote')).body).toMatchObject({ shoppingAmount: 3000, freeMin: 120, fee: 0 });
    await w.receipt(m.id, 2, 'R-4', 2500, '2026-11-09T11:00:00');
    w.clock.set('2026-11-09T13:40:00');
    expect((await w.exit('P-0001')).body).toMatchObject({ shoppingAmount: 5500, freeMin: 180, fee: 600 }); // 13:00 から 40 分 → 2 単位
    expect((await other.c.get('/api/parking/P-0001/quote')).status).toBe(404); // 他人の駐車は見えない
  });
  it('映画は 3 時間加算、合計 5 時間まで。夜間・24 時間最大料金', async () => {
    const w = await world('2026-11-09T18:00:00');
    const m = await w.member('m1@x.example.com');
    await w.staff.post('/api/parking/entries', { ticketNo: 'P-0001' });
    await m.c.post('/api/parking/P-0001/link');
    w.clock.set('2026-11-10T00:30:00');
    await w.receipt(m.id, 3, 'C-1', 1900, '2026-11-09T18:10:00');
    await w.receipt(m.id, 1, 'R-1', 6000, '2026-11-09T21:00:00');
    // 無料は 180 + 180 → 上限 300 分。23:00 から課金: 23:00〜00:30 は夜 60 分 100 円 × 2
    expect((await w.exit('P-0001')).body).toMatchObject({ cinema: true, freeMin: 300, fee: 200 });
    const w2 = await world('2026-11-09T09:00:00');
    await w2.staff.post('/api/parking/entries', { ticketNo: 'P-0009' });
    w2.clock.set('2026-11-10T10:00:00');
    expect((await w2.exit('P-0009')).body).toMatchObject({ fee: 2000 + 600, capped: true }); // 24 時間で最大 2,000 + 残り 1 時間
  });
  it('使ったレシートは次の駐車の割引に使えない。同じレシートの二重登録は 409', async () => {
    const w = await world();
    const m = await w.member('m1@x.example.com');
    await w.staff.post('/api/parking/entries', { ticketNo: 'P-0001' });
    await m.c.post('/api/parking/P-0001/link');
    w.clock.set('2026-11-09T11:00:00');
    await w.receipt(m.id, 1, 'R-1', 6000, '2026-11-09T10:30:00');
    expect((await w.receipt(m.id, 1, 'R-1', 6000, '2026-11-09T10:30:00')).status).toBe(409);
    expect((await w.receipt(m.id, 2, 'R-1', 100, '2026-11-09T10:30:00')).status).toBe(201); // 別のテナントなら同じ番号でも可
    await w.exit('P-0001');
    // 同じ日にもう一度入庫しても、前のレシートでは無料にならない
    await w.staff.post('/api/parking/entries', { ticketNo: 'P-0002' });
    await m.c.post('/api/parking/P-0002/link');
    w.clock.set('2026-11-09T12:00:00');
    expect((await m.c.get('/api/parking/P-0002/quote')).body).toMatchObject({ shoppingAmount: 0, fee: 600 });
  });
  it('精算機の再送(同じ Idempotency-Key)は二重に精算せず同じ結果。キーなしは 400、別の券に同じキーは 422', async () => {
    const w = await world();
    await w.staff.post('/api/parking/entries', { ticketNo: 'P-0001' });
    await w.staff.post('/api/parking/entries', { ticketNo: 'P-0002' });
    w.clock.set('2026-11-09T11:00:00');
    const a = await w.exit('P-0001', 'gate-1');
    w.clock.set('2026-11-09T11:05:00');
    const b = await w.exit('P-0001', 'gate-1');
    expect(b.status).toBe(200);
    expect(b.body).toEqual(a.body);
    expect(b.headers.get('idempotency-replayed')).toBe('true');
    expect((await w.exit('P-0001', 'gate-2')).status).toBe(409); // 別のキーでは出庫済み
    expect((await w.staff.post('/api/parking/P-0002/exit')).status).toBe(400);
    expect((await w.exit('P-0002', 'gate-1')).status).toBe(422);
  });
  it('別の会員がひも付けた駐車券は 409。購入日時は時差つきの実在する日時だけ', async () => {
    const w = await world();
    const m1 = await w.member('m1@x.example.com'), m2 = await w.member('m2@x.example.com');
    await w.staff.post('/api/parking/entries', { ticketNo: 'P-0001' });
    expect((await m1.c.post('/api/parking/P-0001/link')).status).toBe(200);
    expect((await m2.c.post('/api/parking/P-0001/link')).status).toBe(409);
    expect((await w.staff.post('/api/receipts', { memberId: m1.id, tenantId: 1, receiptNo: 'X', amount: 100, purchasedAt: '2026-02-30T10:00:00+09:00' })).status).toBe(422);
    expect((await w.staff.post('/api/receipts', { memberId: m1.id, tenantId: 1, receiptNo: 'X', amount: 100, purchasedAt: '2026-11-09T09:00:00' })).status).toBe(422);
    expect((await w.receipt(m1.id, 1, 'X', 100, '2026-11-09T10:30:00')).status).toBe(422); // 未来
  });
});

describe('クーポン', () => {
  it('先着の上限・お一人様の枚数・配布期間(日本時間の日付)', async () => {
    const w = await world('2026-11-09T23:30:00');
    const c = (await w.admin.post('/api/coupons', { title: '雑貨 10%OFF', tenantId: 1, validFrom: '2026-11-10', validTo: '2026-11-15', perMember: 2, totalLimit: 3 })).body;
    const m1 = await w.member('m1@x.example.com'), m2 = await w.member('m2@x.example.com');
    expect((await m1.c.post(`/api/coupons/${c.id}/claim`)).status).toBe(409); // まだ 11/9
    w.clock.set('2026-11-10T00:00:00');
    expect((await m1.c.post(`/api/coupons/${c.id}/claim`)).status).toBe(201);
    expect((await m1.c.post(`/api/coupons/${c.id}/claim`)).status).toBe(201);
    expect((await m1.c.post(`/api/coupons/${c.id}/claim`)).body.error.message).toContain('2 枚まで');
    expect((await m2.c.post(`/api/coupons/${c.id}/claim`)).status).toBe(201);
    expect((await m2.c.post(`/api/coupons/${c.id}/claim`)).body.error.message).toContain('上限');
    expect(w.db.prepare('SELECT issued FROM coupons').get()).toEqual({ issued: 3 });
  });
  it('店頭での使用は 1 回だけ、期限切れは使えない。会員は使用操作できない', async () => {
    const w = await world();
    const c = (await w.admin.post('/api/coupons', { title: '書籍 500 円引き', tenantId: 2, validFrom: '2026-11-09', validTo: '2026-11-09', perMember: 1, totalLimit: 100 })).body;
    const m = await w.member('m1@x.example.com');
    const a = (await m.c.post(`/api/coupons/${c.id}/claim`)).body.claimId;
    const b = (await (await w.member('m2@x.example.com')).c.post(`/api/coupons/${c.id}/claim`)).body.claimId;
    expect((await m.c.post(`/api/coupon-claims/${a}/redeem`)).status).toBe(403);
    expect((await w.staff.post(`/api/coupon-claims/${a}/redeem`)).status).toBe(200);
    expect((await w.staff.post(`/api/coupon-claims/${a}/redeem`)).status).toBe(409);
    w.clock.set('2026-11-10T00:00:00');
    expect((await w.staff.post(`/api/coupon-claims/${b}/redeem`)).body.error.message).toBe('有効期限切れです');
    expect((await w.admin.post('/api/coupons', { title: 'x', tenantId: 1, validFrom: '2026-11-10', validTo: '2026-11-09', perMember: 1, totalLimit: 1 })).status).toBe(422);
  });
});
