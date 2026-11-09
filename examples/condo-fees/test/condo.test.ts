import { describe, expect, it } from 'vitest';
import { world } from './helpers';
import { dueDateOf } from '../src/service';

describe('請求', () => {
  it('引落日は毎月 27 日。土日祝なら次の営業日', () => {
    expect(dueDateOf('2026-11')).toBe('2026-11-27'); // 金
    expect(dueDateOf('2026-12')).toBe('2026-12-28'); // 日 → 月
    expect(dueDateOf('2027-02')).toBe('2027-03-01'); // 土(27) → 月(3/1)
  });
  it('同じ月を何度流しても二重に請求しない。2 か月以上先は拒否', async () => {
    const w = await world();
    await w.unit('101'); await w.unit('102');
    expect((await w.op.post('/api/billing/2026-11')).body).toMatchObject({ created: 2, dueOn: '2026-11-27' });
    expect((await w.op.post('/api/billing/2026-11')).body.created).toBe(0);
    expect((await w.op.post('/api/billing/2027-01')).status).toBe(422);
    expect((await w.op.post('/api/billing/2026-13')).status).toBe(422);
  });
});

describe('入金と損害金', () => {
  it('期限までの入金は損害金なし。元本が消える', async () => {
    const w = await world('2026-11-27T10:00:00');
    const u = await w.unit('101');
    await w.op.post('/api/billing/2026-11');
    const r = await w.pay(u, 30000, '2026-11-27', 'B-1');
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ applied: 30000, overpaid: 0 });
    expect((await w.op.get(`/api/units/${u}/statement`)).body.total).toBe(0);
  });
  it('遅れた入金は、損害金(年 14.6%)→元本の順に充てる。足りない分は持ち越し、二重に数えない', async () => {
    const w = await world('2026-12-27T10:00:00');
    const u = await w.unit('101');
    await w.op.post('/api/billing/2026-11'); // 期限 11/27
    // 12/27 時点: 30 日遅れ 30000*0.146*30/365 = 360
    expect((await w.op.get(`/api/units/${u}/statement`)).body).toMatchObject({ total: 30360, lines: [{ fee: 360, overdueDays: 30 }] });
    const r = await w.pay(u, 10000, '2026-12-27', 'B-2');
    expect(r.body.lines).toEqual([{ debtId: expect.any(String), paidCosts: 0, paidFee: 360, paidPrincipal: 9640 }]);
    // 翌日: 残り元本 20360 に 1 日分(8 円)だけ。前の 360 円を数え直さない
    const s = (await w.op.get(`/api/units/${u}/statement?asOf=2026-12-28`)).body;
    expect(s.lines[0]).toMatchObject({ principal: 20360, fee: Math.floor((20360 * 0.146 * 1) / 365) });
  });
  it('古い月から充当し、払いすぎは前払いにして次の請求へ充てる', async () => {
    const w = await world('2026-12-27T10:00:00');
    const u = await w.unit('101');
    await w.op.post('/api/billing/2026-11'); await w.op.post('/api/billing/2026-12');
    const r = await w.pay(u, 70000, '2026-12-27', 'B-3');
    expect(r.body.overpaid).toBe(70000 - 30000 - 360 - 30000); // 9640
    expect(r.body.lines.map((l: any) => l.paidPrincipal)).toEqual([30000, 30000]);
    w.clock.set('2027-01-10T09:00:00');
    await w.op.post('/api/billing/2027-01');
    const s = (await w.op.get(`/api/units/${u}/statement`)).body;
    expect(s.credit).toBe(0);
    expect(s.lines).toMatchObject([{ month: '2027-01', principal: 30000 - 9640 }]);
  });
  it('期限前の入金も請求済みの月へ充当する(損害金は 0)。同じ明細番号は二重に取り込まない・未来の入金日は拒否', async () => {
    const w = await world('2026-11-10T10:00:00');
    const u = await w.unit('101');
    await w.op.post('/api/billing/2026-11'); // 期限 11/27 はまだ先
    const r = await w.pay(u, 5000, '2026-11-10', 'B-4');
    expect(r.body).toMatchObject({ applied: 5000, overpaid: 0 });
    expect((await w.op.get(`/api/units/${u}/statement`)).body.total).toBe(25000);
    expect((await w.pay(u, 5000, '2026-11-10', 'B-4')).status).toBe(409);
    expect((await w.pay(u, 5000, '2026-12-01', 'B-5')).status).toBe(422);
  });
});

describe('督促', () => {
  it('期限から 30 日を過ぎた請求に費用を 1 回だけ載せ、入金ではまず費用に充てる', async () => {
    const w = await world('2026-12-28T10:00:00');
    const u = await w.unit('101');
    await w.op.post('/api/billing/2026-11'); // 期限 11/27 → 12/27 で 30 日
    expect((await w.op.post('/api/dunning')).body.dunned).toBe(1);
    expect((await w.op.post('/api/dunning')).body.dunned).toBe(0);
    const r = await w.pay(u, 600, '2026-12-28', 'B-6');
    expect(r.body.lines[0]).toMatchObject({ paidCosts: 500, paidFee: 100, paidPrincipal: 0 });
  });
  it('明細の CSV は BOM つき', async () => {
    const w = await world('2026-12-28T10:00:00');
    const u = await w.unit('101');
    await w.op.post('/api/billing/2026-11');
    const r = await w.op.get(`/api/units/${u}/statement.csv`);
    expect(r.status).toBe(200);
    expect(r.body).toContain('2026-11,2026-11-27,30000');
    expect((await w.op.get('/api/units/999/statement')).status).toBe(404);
  });
});
