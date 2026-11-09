import { describe, expect, it } from 'vitest';
import { world } from './helpers';

const amounts = (cs: { month: string; kind: string; amount: number; status: string }[]) => cs.map((c) => `${c.month} ${c.kind} ${c.amount} ${c.status}`);

describe('申込と区画の空き', () => {
  it('11/10 開始: 初回は 11 月の日割り(21/30 日)+ 12 月分。月額は申込時点で固定', async () => {
    const w = await world();
    const k = await w.contract(1, '2026-11-10');
    expect(k.contract.number).toBe('PK-202611-0001');
    expect(amounts(k.charges)).toEqual(['2026-11 initial 11550 unpaid', '2026-12 initial 16500 unpaid']);
    w.db.exec('UPDATE spaces SET monthly_rent = 20000 WHERE id = 1');
    expect((await w.staff.get(`/api/contracts/${k.contract.id}`)).body.contract.monthlyRent).toBe(16500);
  });
  it('契約中・使用不可の区画は申し込めない。過去の開始日・実在しない日付は 422', async () => {
    const w = await world();
    await w.contract(1, '2026-11-10');
    expect((await w.staff.post('/api/contracts', { spaceId: 1, customerName: '佐藤', startOn: '2027-04-01' })).status).toBe(409);
    expect((await w.staff.post('/api/contracts', { spaceId: 3, customerName: '佐藤', startOn: '2026-12-01' })).status).toBe(409);
    expect((await w.staff.post('/api/contracts', { spaceId: 2, customerName: '佐藤', startOn: '2026-11-01' })).status).toBe(422);
    expect((await w.staff.post('/api/contracts', { spaceId: 2, customerName: '佐藤', startOn: '2026-02-30' })).status).toBe(422);
  });
  it('区画の状況: 空き・申込中・契約中・解約予定(次に申し込める日)・使用不可', async () => {
    const w = await world();
    const k = await w.contract(1, '2026-11-10');
    await w.staff.post('/api/contracts', { spaceId: 2, customerName: '佐藤', startOn: '2026-12-01' });
    let s = (await w.staff.get('/api/lots/1/spaces?on=2026-11-02')).body.spaces;
    expect(s.map((x: any) => [x.label, x.state])).toEqual([['A-01', 'contracted'], ['A-02', 'applied'], ['A-03', 'unusable']]);
    await w.staff.post(`/api/contracts/${k.contract.id}/cancel`, { endOn: '2026-12-31' });
    s = (await w.staff.get('/api/lots/1/spaces?on=2026-11-02')).body.spaces;
    expect(s[0]).toMatchObject({ state: 'ending', availableFrom: '2027-01-01' });
    // 解約予定の区画には、解約日の翌日から次の申込ができる
    const clash = await w.staff.post('/api/contracts', { spaceId: 1, customerName: '佐藤', startOn: '2026-12-31' });
    expect(clash.body.error.details).toEqual({ availableFrom: '2027-01-01' });
    expect((await w.staff.post('/api/contracts', { spaceId: 1, customerName: '佐藤', startOn: '2027-01-01' })).status).toBe(201);
    expect((await w.staff.get('/api/lots/1/spaces?on=2027-01-05')).body.spaces[0].state).toBe('applied');
  });
  it('申込の取消は申込中だけ。契約開始後は 409', async () => {
    const w = await world();
    const k = await w.contract(1, '2026-11-10');
    expect((await w.staff.post(`/api/contracts/${k.contract.id}/withdraw`)).status).toBe(409);
  });
});

describe('月次請求と解約', () => {
  it('月次請求は 2 回実行しても重複せず、初回で請求済みの月は作らない', async () => {
    const w = await world();
    await w.contract(1, '2026-11-10');
    expect((await w.staff.post('/api/billing/runs', { month: '2026-12' })).body.created).toBe(0);
    expect((await w.staff.post('/api/billing/runs', { month: '2027-01' })).body.created).toBe(1);
    expect((await w.staff.post('/api/billing/runs', { month: '2027-01' })).body.created).toBe(0);
  });
  it('解約は 1 か月前の申し出・月末のみ。満たさなければ 422 で最短の日', async () => {
    const w = await world('2026-12-10T10:00:00');
    const k = await w.contract(1, '2026-12-10');
    const early = await w.staff.post(`/api/contracts/${k.contract.id}/cancel`, { endOn: '2026-12-31' });
    expect(early.status).toBe(422);
    expect(early.body.error.details).toEqual({ earliest: '2027-01-31' });
    expect((await w.staff.post(`/api/contracts/${k.contract.id}/cancel`, { endOn: '2027-02-15' })).body.error.message).toContain('月末');
    expect((await w.staff.post(`/api/contracts/${k.contract.id}/cancel`, { endOn: '2027-01-31' })).body.contract).toMatchObject({ status: 'cancel_requested', endOn: '2027-01-31' });
  });
  it('解約日より後の前払い分: 未入金は取り消し、入金済みは返金を作る。撤回で元に戻す', async () => {
    const w = await world();
    const k = await w.contract(1, '2026-11-10');
    await w.staff.post('/api/billing/runs', { month: '2027-01' });
    await w.staff.post('/api/billing/runs', { month: '2027-02' });
    await w.payAll(k.contract.id); // 11〜2 月分を入金済み
    await w.staff.post('/api/billing/runs', { month: '2027-03' }); // 3 月分は未入金
    w.clock.set('2026-12-15');
    const r = (await w.staff.post(`/api/contracts/${k.contract.id}/cancel`, { endOn: '2027-01-31' })).body;
    expect(amounts(r.charges)).toEqual([
      '2026-11 initial 11550 paid', '2026-12 initial 16500 paid', '2027-01 monthly 16500 paid',
      '2027-02 monthly 16500 paid', '2027-02 refund -16500 unpaid', '2027-03 monthly 16500 void',
    ]);
    const back = (await w.staff.post(`/api/contracts/${k.contract.id}/revoke-cancel`)).body;
    expect(back.contract).toMatchObject({ status: 'active', endOn: null });
    expect(amounts(back.charges)).toEqual(['2026-11 initial 11550 paid', '2026-12 initial 16500 paid', '2027-01 monthly 16500 paid', '2027-02 monthly 16500 paid', '2027-03 monthly 16500 unpaid']);
  });
  it('解約日を過ぎると夜間処理で終了。撤回できず、区画は空きになる', async () => {
    const w = await world();
    const k = await w.contract(1, '2026-11-10');
    await w.staff.post(`/api/contracts/${k.contract.id}/cancel`, { endOn: '2026-12-31' });
    w.clock.set('2026-12-31');
    expect((await w.staff.post('/api/jobs/close-ended')).body.closed).toBe(0);
    w.clock.set('2027-01-01');
    expect((await w.staff.post(`/api/contracts/${k.contract.id}/revoke-cancel`)).status).toBe(409);
    expect((await w.staff.post('/api/jobs/close-ended')).body.closed).toBe(1);
    expect((await w.staff.get('/api/lots/1/spaces?on=2027-01-01')).body.spaces[0].state).toBe('vacant');
    expect((await w.staff.post(`/api/contracts/${k.contract.id}/revoke-cancel`)).status).toBe(409);
  });
});

describe('管理会社への送金', () => {
  it('入金済みだけを集め、手数料 5%(切り捨て)と振込手数料を引く。同じ入金は 2 回送金しない。明細 CSV', async () => {
    const w = await world('2026-11-01T10:00:00');
    const a = await w.contract(1, '2026-11-10', '山田太郎');
    const b = await w.contract(2, '2026-11-01', '佐藤花子');
    await w.contract(4, '2026-11-01', '別の管理会社'); // 会社 2 の区画は含めない
    await w.payAll(a.contract.id);
    await w.staff.post(`/api/charges/${b.charges[0]!.id}/paid`); // 佐藤さんの 11 月分だけ入金
    const r = (await w.staff.post('/api/remittances', { companyId: 1, month: '2026-11' })).body.remittance;
    expect(r).toMatchObject({ number: 'RM-202611-0001', gross: 11550 + 16500, fee: 1402, transferFee: 440, net: 28050 - 1402 - 440, lines: 2 });
    expect((await w.staff.post('/api/remittances', { companyId: 1, month: '2026-11' })).status).toBe(409);
    const csv = (await w.staff.get(`/api/remittances/${r.id}/statement.csv`)).body as string;
    expect(csv).toContain('PK-202611-0001,水前寺第1,A-01,山田太郎,初回,21,11550,2026-11-01');
    expect(csv).toContain('送金額,26208');
    expect(csv).not.toContain('別の管理会社');
    // 12 月分: 遅れて入金された佐藤さんの分は、あとから追加の送金に入る
    const dec1 = (await w.staff.post('/api/remittances', { companyId: 1, month: '2026-12' })).body.remittance;
    expect(dec1.gross).toBe(16500);
    await w.payAll(b.contract.id);
    expect((await w.staff.post('/api/remittances', { companyId: 1, month: '2026-12' })).body.remittance).toMatchObject({ number: 'RM-202611-0003', gross: 16500, lines: 1 });
  });
  it('送金済みの月に後から返金が出て、返金が入金を上回るときは送金を止める(相殺の確認が必要)', async () => {
    const w = await world();
    const k = await w.contract(1, '2026-11-10');
    await w.staff.post('/api/billing/runs', { month: '2027-02' });
    await w.payAll(k.contract.id);
    expect((await w.staff.post('/api/remittances', { companyId: 1, month: '2027-02' })).body.remittance.gross).toBe(16500);
    w.clock.set('2026-12-15');
    const r = (await w.staff.post(`/api/contracts/${k.contract.id}/cancel`, { endOn: '2027-01-31' })).body;
    await w.staff.post(`/api/charges/${r.charges.find((c: any) => c.kind === 'refund').id}/paid`);
    expect((await w.staff.post('/api/remittances', { companyId: 1, month: '2027-02' })).status).toBe(409);
  });
});
