import { describe, expect, it } from 'vitest';
import { world } from './helpers';

const run = (w: Awaited<ReturnType<typeof world>>, from = '2026-11-08', to = '2026-11-08') => w.op.post('/api/reconciliations', { from, to });

describe('取り込み', () => {
  it('同じファイルは 2 回取り込まない。誤りが 1 行でもあれば全体を取り込まない(行番号つき)', async () => {
    const w = await world();
    const rows = ['ch_1,ORD-1,sale,1000,36,2026-11-08T01:00:00Z'];
    expect((await w.file('a.csv', rows)).body).toEqual({ rows: 1 });
    const again = await w.file('b.csv', rows);
    expect(again.status).toBe(409);
    expect(again.body.error.details).toMatchObject({ fileName: 'a.csv' });
    const bad = await w.file('c.csv', ['ch_2,ORD-2,sale,500,18,2026-11-08T01:00:00Z', 'ch_3,ORD-3,gift,500,0,2026-11-08T01:00:00Z', 'ch_4,ORD-4,sale,-5,0,2026-11-08T01:00:00Z', 'ch_5,ORD-5,sale,5,0,no']);
    expect(bad.status).toBe(422);
    expect(bad.body.error.details.errors.map((e: any) => e.line)).toEqual([3, 4, 5]);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM settlements').get() as any).n).toBe(1);
  });
  it('台帳の決済 ID は 1 回だけ。返金は負で持つ', async () => {
    const w = await world();
    expect((await w.sale('ch_1', 'ORD-1', 1000)).status).toBe(201);
    expect((await w.sale('ch_1', 'ORD-1', 1000)).status).toBe(409);
    await w.sale('re_1', 'ORD-1', 300, '2026-11-08T11:00:00+09:00', 'refund');
    expect((w.db.prepare("SELECT amount FROM ledger WHERE charge_id = 're_1'").get() as any).amount).toBe(-300);
  });
});

describe('突合', () => {
  it('一致・金額差・台帳漏れ・入金漏れを分ける。対応済みにすると clean', async () => {
    const w = await world();
    await w.sale('ch_1', 'ORD-1', 1000); await w.sale('ch_2', 'ORD-2', 500); await w.sale('ch_3', 'ORD-3', 300);
    await w.file('a.csv', ['ch_1,ORD-1,sale,1000,36,2026-11-08T01:00:00Z', 'ch_2,ORD-2,sale,450,16,2026-11-08T02:00:00Z', 'ch_9,ORD-9,sale,700,25,2026-11-08T03:00:00Z']);
    const r = await run(w);
    expect(r.body.summary).toMatchObject({ matched: 1, mismatched: 1, missingInSettlement: 1, missingInLedger: 1, duplicates: 0, totals: { ours: 1800, theirs: 2150, diff: 350 } });
    const got = (await w.op.get(`/api/reconciliations/${r.body.id}`)).body;
    expect(got.items.map((x: any) => x.kind).sort()).toEqual(['amount_mismatch', 'missing_in_ledger', 'missing_in_settlement']);
    expect(got.items.find((x: any) => x.kind === 'amount_mismatch').diff).toBe(-50);
    expect(got.clean).toBe(false);
    for (const it of got.items) expect((await w.op.post(`/api/recon-items/${it.id}/resolve`, { note: '確認済み' })).status).toBe(200);
    expect((await w.op.post(`/api/recon-items/${got.items[0].id}/resolve`, { note: 'x' })).status).toBe(409);
    expect((await w.op.get(`/api/reconciliations/${r.body.id}`)).body.clean).toBe(true);
    expect((await w.op.get(`/api/reconciliations/${r.body.id}/items.csv`)).body).toContain('amount_mismatch,-50,済,確認済み');
  });
  it('日付は日本時間の暦で数える: 決済会社の UTC 11/08 15:30 は日本時間 11/09 0:30', async () => {
    const w = await world();
    await w.sale('ch_1', 'ORD-1', 1000, '2026-11-09T00:30:00+09:00');
    await w.file('a.csv', ['ch_1,ORD-1,sale,1000,36,2026-11-08T15:30:00Z']);
    expect((await run(w, '2026-11-09', '2026-11-09')).body.summary).toMatchObject({ matched: 1, missingInLedger: 0, missingInSettlement: 0 });
    expect((await run(w, '2026-11-08', '2026-11-08')).body.summary).toMatchObject({ matched: 0, missingInLedger: 0 }); // UTC の日付で数えると 11/08 に入ってしまう
  });
  it('決済会社が同じ決済 ID を 2 行送ってきた → 重複として報告(どちらかを黙って採らない)', async () => {
    const w = await world();
    await w.sale('ch_1', 'ORD-1', 1000);
    await w.file('a.csv', ['ch_1,ORD-1,sale,1000,36,2026-11-08T01:00:00Z', 'ch_1,ORD-1,sale,1000,36,2026-11-08T01:00:00Z']);
    const r = await run(w);
    expect(r.body.summary).toMatchObject({ matched: 0, duplicates: 1, suspectedDoubleCharge: 1 });
    expect((await w.op.get(`/api/reconciliations/${r.body.id}`)).body.items.map((x: any) => x.kind).sort()).toEqual(['duplicate_key', 'order_count_mismatch']);
  });
  it('同じ注文に別の決済 ID で 2 回課金されていたら二重請求の疑いとして出る', async () => {
    const w = await world();
    await w.sale('ch_1', 'ORD-1', 1000);
    await w.file('a.csv', ['ch_1,ORD-1,sale,1000,36,2026-11-08T01:00:00Z', 'ch_2,ORD-1,sale,1000,36,2026-11-08T01:00:05Z']);
    const r = await run(w);
    const dc = (await w.op.get(`/api/reconciliations/${r.body.id}`)).body.items.find((x: any) => x.kind === 'order_count_mismatch');
    expect(dc).toMatchObject({ diff: 1000, detail: { group: 'ORD-1', ours: 1, theirs: 2 } });
  });
  it('返金は負の金額どうしで突合する。期間の指定が逆なら 422', async () => {
    const w = await world();
    await w.sale('re_1', 'ORD-1', 300, '2026-11-08T11:00:00+09:00', 'refund');
    await w.file('a.csv', ['re_1,ORD-1,refund,300,0,2026-11-08T02:00:00Z']);
    expect((await run(w)).body.summary).toMatchObject({ matched: 1, totals: { diff: 0 } });
    expect((await run(w, '2026-11-09', '2026-11-08')).status).toBe(422);
  });
});

describe('振込の消込', () => {
  it('入金額(手数料を引いた純額)になる精算の組み合わせを探して消し込む。二重の消込はできない', async () => {
    const w = await world();
    await w.file('a.csv', ['ch_1,ORD-1,sale,1000,36,2026-11-08T01:00:00Z', 'ch_2,ORD-2,sale,500,18,2026-11-08T02:00:00Z', 'ch_3,ORD-3,sale,300,11,2026-11-08T03:00:00Z', 'ch_4,ORD-4,sale,2000,72,2026-11-08T04:00:00Z']);
    // 純額: 964, 482, 289, 1928。964 + 482 + 289 = 1735
    const r = await w.op.post('/api/payouts', { amount: 1735, paidOn: '2026-11-12' });
    expect(r.status).toBe(201);
    expect(r.body.settlements).toBe(3);
    expect((await w.op.post('/api/payouts', { amount: 1735, paidOn: '2026-11-12' })).status).toBe(422); // 消込済みで組み合わせが無い
    expect((await w.op.post('/api/payouts', { amount: 1928, paidOn: '2026-11-12' })).status).toBe(201);
  });
  it('組み合わせが複数なら 409 で候補を返し、選んで消し込める。合計が合わない選択は 422', async () => {
    const w = await world();
    await w.file('a.csv', ['ch_1,ORD-1,sale,500,0,2026-11-08T01:00:00Z', 'ch_2,ORD-2,sale,500,0,2026-11-08T02:00:00Z', 'ch_3,ORD-3,sale,300,0,2026-11-08T03:00:00Z', 'ch_4,ORD-4,sale,200,0,2026-11-08T04:00:00Z']);
    const amb = await w.op.post('/api/payouts', { amount: 1000, paidOn: '2026-11-12' });
    expect(amb.status).toBe(409);
    expect(amb.body.error.details.candidates).toHaveLength(2);
    const ids = (w.db.prepare("SELECT id FROM settlements WHERE charge_id IN ('ch_1', 'ch_2')").all() as any[]).map((x) => x.id);
    expect((await w.op.post('/api/payouts', { amount: 900, paidOn: '2026-11-12', settlementIds: ids })).status).toBe(422);
    expect((await w.op.post('/api/payouts', { amount: 1000, paidOn: '2026-11-12', settlementIds: ids })).status).toBe(201);
  });
});
