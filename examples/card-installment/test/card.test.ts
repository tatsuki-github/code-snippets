import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('契約', () => {
  it('締め日(15 日)までの購入は翌月、過ぎたら翌々月から請求。支払日は 10 日、休日なら次の営業日', async () => {
    const w = await world('2026-11-20T10:00:00');
    const c = await w.customer();
    const a = await w.buy(c, 120000, '2026-11-15', { months: 12 });
    expect(a.body).toMatchObject({ firstPayMonth: '2026-12', firstDueOn: '2026-12-10' });
    const b = await w.buy(c, 120000, '2026-11-16', { months: 12 });
    expect(b.body).toMatchObject({ firstPayMonth: '2027-01', firstDueOn: '2027-01-12' }); // 1/10 は日曜・11 日は祝日(建国記念の日は 2 月)→ 1/11 は成人の日で休み → 1/12
    expect(b.body.number).toBe('CT-202611-00002');
  });
  it('返済予定表: 元本の合計が購入額、最終回で残高 0。実質年率を計算して返す', async () => {
    const w = await world('2026-11-20T10:00:00');
    const c = await w.customer();
    const r = (await w.buy(c, 120000, '2026-11-01', { months: 12 })).body;
    expect(r.schedule).toHaveLength(12);
    expect(r.schedule.reduce((s: number, x: any) => s + x.principal, 0)).toBe(120000);
    expect(r.schedule[11].balance).toBe(0);
    expect(r.apr).toBeCloseTo(0.135, 3);
    const free = (await w.buy(c, 30000, '2026-11-01', { months: 3 })).body; // 手数料 0 の 3 回払い
    expect(free.totalPayment).toBe(30000);
    expect(free.apr).toBeCloseTo(0, 6);
  });
  it('リボ: 支払額が手数料以下なら 422。回数にない分割は 422。未来の購入日は 422', async () => {
    const w = await world('2026-11-20T10:00:00');
    const c = await w.customer();
    const ok = (await w.buy(c, 100000, '2026-11-01', { monthlyPayment: 10000 })).body;
    expect(ok).toMatchObject({ kind: 'revolving' });
    expect(ok.schedule[0]).toMatchObject({ interest: 1250, principal: 8750 });
    expect((await w.buy(c, 100000, '2026-11-01', { monthlyPayment: 1000 })).status).toBe(422);
    expect((await w.buy(c, 100000, '2026-11-01', { months: 5 })).status).toBe(422);
    expect((await w.buy(c, 100000, '2026-11-21', { months: 3 })).status).toBe(422);
  });
});

describe('請求と入金', () => {
  it('同じ月を何度流しても二重にならない。お客様の契約をまとめて 1 通', async () => {
    const w = await world('2026-11-20T10:00:00');
    const c = await w.customer();
    await w.buy(c, 30000, '2026-11-01', { months: 3 }); await w.buy(c, 60000, '2026-11-02', { months: 3 });
    expect((await w.op.post('/api/billing/2026-12')).body).toMatchObject({ created: 1, dueOn: '2026-12-10' });
    expect((await w.op.post('/api/billing/2026-12')).body.created).toBe(0);
    const [s] = (await w.op.get(`/api/customers/${c}/statements`)).body;
    expect(s.total).toBe(10000 + 20000);
  });
  it('期限内の入金は損害金なし。遅れると損害金 → 元本の順、部分入金は持ち越し。同じ明細番号は 409', async () => {
    const w = await world('2026-12-10T10:00:00');
    const c = await w.customer();
    await w.buy(c, 30000, '2026-11-01', { months: 3 });
    await w.op.post('/api/billing/2026-12');
    const id = (await w.op.get(`/api/customers/${c}/statements`)).body[0].id;
    w.clock.set('2026-12-30T10:00:00'); // 20 日遅れ。年 14.6% で 10000 × 0.146 × 20 / 365 = 80
    expect((await w.op.get(`/api/statements/${id}`)).body).toMatchObject({ lateFee: 80, due: 10080, overdue: true });
    const r = await w.op.post(`/api/statements/${id}/payments`, { amount: 5000, paidOn: '2026-12-30', reference: 'B-1' });
    expect(r.body).toEqual({ paidFee: 80, paidPrincipal: 4920, overpaid: 0, remaining: 5080 });
    expect((await w.op.post(`/api/statements/${id}/payments`, { amount: 5000, paidOn: '2026-12-30', reference: 'B-1' })).status).toBe(409);
    expect((await w.op.post(`/api/statements/${id}/payments`, { amount: 5080, paidOn: '2026-12-30', reference: 'B-2' })).body.remaining).toBe(0);
  });
  it('支払日当日の入金は損害金なし。返済予定表の CSV', async () => {
    const w = await world('2026-12-10T10:00:00');
    const c = await w.customer();
    const k = (await w.buy(c, 30000, '2026-11-01', { months: 3 })).body;
    await w.op.post('/api/billing/2026-12');
    const id = (await w.op.get(`/api/customers/${c}/statements`)).body[0].id;
    expect((await w.op.post(`/api/statements/${id}/payments`, { amount: 10000, paidOn: '2026-12-10', reference: 'B-1' })).body).toMatchObject({ paidFee: 0, remaining: 0 });
    expect((await w.op.get(`/api/contracts/${k.id}/schedule.csv`)).body).toContain('1,2026-12,10000,10000,0,20000');
  });
});
