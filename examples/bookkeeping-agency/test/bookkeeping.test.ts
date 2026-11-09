import { describe, expect, it } from 'vitest';
import { world } from './helpers';

const L = (date: string, description: string, amount: number, balance?: number) => ({ date, description, amount, ...(balance !== undefined ? { balance } : {}) });

describe('取り込みと仕訳の候補', () => {
  it('ルールで勘定科目を決め(半角カナの摘要でも当たる)、当たらなければ仮払金で要確認', async () => {
    const w = await world();
    const c = await w.client();
    await w.rule(c, { id: 'jr', contains: ['スイカ', 'JR'], account: 'travel', direction: 'out' });
    const r = await w.lines(c, [L('2026-11-02', 'ｽｲｶ ﾁｬｰｼﾞ', -3000), L('2026-11-03', '不明な支払い', -1200), L('2026-11-04', 'ｶ)ﾃｽﾄ ﾌﾘｺﾐ', 220000)]);
    expect(r.body).toEqual({ imported: 3, duplicates: 0, needsReview: 2 });
    const es = (await w.op.get(`/api/clients/${c}/entries`)).body;
    expect(es.map((e: any) => [e.debit, e.credit, e.amount, e.needsReview])).toEqual([['travel', 'bank', 3000, false], ['suspense_payment', 'bank', 1200, true], ['bank', 'suspense_receipt', 220000, true]]);
  });
  it('期間が重なる明細の再取り込みで重複しない。同じ日に同じ金額の支払いが 2 件あっても(残高が違えば)両方残る', async () => {
    const w = await world();
    const c = await w.client();
    const a = [L('2026-11-02', 'コンビニ', -500, 9500), L('2026-11-02', 'コンビニ', -500, 9000), L('2026-11-03', '雑費', -100, 8900)];
    expect((await w.lines(c, a)).body.imported).toBe(3);
    expect((await w.lines(c, [...a, L('2026-11-04', '新規', -200, 8700)])).body).toMatchObject({ imported: 1, duplicates: 3 });
    expect((await w.op.get(`/api/clients/${c}/entries`)).body).toHaveLength(4);
  });
  it('締め済みの月の明細が含まれていれば全体を取り込まない(422、行を返す)', async () => {
    const w = await world();
    const c = await w.client();
    await w.lines(c, [L('2026-10-05', 'X', -100)]);
    const e = (await w.op.get(`/api/clients/${c}/entries`)).body[0];
    await w.op.post(`/api/entries/${e.id}/confirm`, { account: 'supplies' });
    expect((await w.op.post(`/api/clients/${c}/close`, { month: '2026-10' })).status).toBe(200);
    const r = await w.lines(c, [L('2026-11-01', '新しい', -100), L('2026-10-20', '古い', -100)]);
    expect(r.status).toBe(422);
    expect(r.body.error.details).toEqual({ lines: [1], closedThrough: '2026-10' });
    expect((await w.op.get(`/api/clients/${c}/entries`)).body).toHaveLength(1);
  });
});

describe('確定・取り消し・学習', () => {
  it('仮勘定の仕訳は科目を直さないと確定できない。科目を直すと出金は借方・入金は貸方が変わる。bank は指定できない', async () => {
    const w = await world();
    const c = await w.client();
    await w.lines(c, [L('2026-11-03', '不明な支払い', -1200), L('2026-11-04', '不明な入金', 500)]);
    const [out, inn] = (await w.op.get(`/api/clients/${c}/entries`)).body;
    expect((await w.op.post(`/api/entries/${out.id}/confirm`)).status).toBe(422);
    expect((await w.op.post(`/api/entries/${out.id}/confirm`, { account: 'bank' })).status).toBe(422);
    expect((await w.op.post(`/api/entries/${out.id}/confirm`, { account: 'rent' })).body).toMatchObject({ debit: 'rent', credit: 'bank', status: 'confirmed', needsReview: false });
    expect((await w.op.post(`/api/entries/${inn.id}/confirm`, { account: 'sales' })).body).toMatchObject({ debit: 'bank', credit: 'sales' });
    expect((await w.op.post(`/api/entries/${out.id}/confirm`, { account: 'rent' })).status).toBe(409);
  });
  it('learn を付けると同じ摘要を覚え、次の取り込みから自動で科目が付く', async () => {
    const w = await world();
    const c = await w.client();
    await w.lines(c, [L('2026-11-03', 'ﾃﾞﾝｷﾀﾞｲ ｷｭｳｼｭｳ', -8000)]);
    const e = (await w.op.get(`/api/clients/${c}/entries`)).body[0];
    await w.op.post(`/api/entries/${e.id}/confirm`, { account: 'comm', learn: true });
    const r = await w.lines(c, [L('2026-12-03', 'デンキダイ キュウシュウ', -9000)]);
    expect(r.body.needsReview).toBe(0);
    expect((await w.op.get(`/api/clients/${c}/entries?status=suggested`)).body[0]).toMatchObject({ debit: 'comm', needsReview: false });
  });
  it('確定した仕訳の取り消しは、借方と貸方を入れ替えた赤伝を足す(元の仕訳は変えない)。試算表は差し引きでゼロに戻る', async () => {
    const w = await world();
    const c = await w.client();
    await w.lines(c, [L('2026-11-03', '消耗品', -1200)]);
    const e = (await w.op.get(`/api/clients/${c}/entries`)).body[0];
    await w.op.post(`/api/entries/${e.id}/confirm`, { account: 'supplies' });
    expect((await w.op.get(`/api/clients/${c}/trial-balance`)).body.rows.find((r: any) => r.account === 'supplies').balance).toBe(1200);
    const rev = await w.op.post(`/api/entries/${e.id}/reverse`);
    expect(rev.body).toMatchObject({ debit: 'bank', credit: 'supplies', amount: 1200, reverses: e.id, status: 'confirmed' });
    const t = (await w.op.get(`/api/clients/${c}/trial-balance`)).body;
    expect(t.rows.find((r: any) => r.account === 'supplies').balance).toBe(0);
    expect(t.balanced).toBe(true);
    expect((await w.op.post(`/api/entries/${e.id}/reverse`)).status).toBe(409); // 取り消し済み
    expect((await w.op.get(`/api/clients/${c}/entries?status=reversed`)).body).toHaveLength(1);
  });
});

describe('試算表と月の締め', () => {
  it('確定した仕訳だけを集計し、貸借が一致する。月までの累計。CSV', async () => {
    const w = await world();
    const c = await w.client();
    await w.rule(c, { id: 's', contains: ['テスト商事'], account: 'sales', direction: 'in' });
    await w.lines(c, [L('2026-10-31', 'テスト商事', 100000), L('2026-11-05', 'テスト商事', 50000), L('2026-11-06', '候補のまま', -100)]);
    for (const e of (await w.op.get(`/api/clients/${c}/entries?status=suggested`)).body.filter((x: any) => !x.needsReview)) await w.op.post(`/api/entries/${e.id}/confirm`);
    const oct = (await w.op.get(`/api/clients/${c}/trial-balance?month=2026-10`)).body;
    expect(oct).toMatchObject({ balanced: true, debitTotal: 100000 });
    const nov = (await w.op.get(`/api/clients/${c}/trial-balance?month=2026-11`)).body;
    expect(nov.rows.find((r: any) => r.account === 'sales').balance).toBe(150000); // 候補のままの -100 は入らない
    expect((await w.op.get(`/api/clients/${c}/trial-balance.csv`)).body).toContain('売上高,revenue,0,150000,150000');
    expect((await w.op.get(`/api/clients/${c}/trial-balance?month=2026-13`)).status).toBe(422);
  });
  it('候補が残っていれば締められない。締めたあとはその月の確定・取り消しができない', async () => {
    const w = await world();
    const c = await w.client();
    await w.lines(c, [L('2026-10-05', 'A', -100), L('2026-10-06', 'B', -200)]);
    const [a, b] = (await w.op.get(`/api/clients/${c}/entries`)).body;
    await w.op.post(`/api/entries/${a.id}/confirm`, { account: 'supplies' });
    const no = await w.op.post(`/api/clients/${c}/close`, { month: '2026-10' });
    expect(no.status).toBe(409);
    expect(no.body.error.details).toEqual({ pending: 1 });
    await w.op.post(`/api/entries/${b.id}/confirm`, { account: 'supplies' });
    expect((await w.op.post(`/api/clients/${c}/close`, { month: '2026-10' })).status).toBe(200);
    expect((await w.op.post(`/api/entries/${a.id}/reverse`)).status).toBe(409);
    expect((await w.op.post(`/api/clients/${c}/close`, { month: '2026-10' })).status).toBe(409);
  });
});
