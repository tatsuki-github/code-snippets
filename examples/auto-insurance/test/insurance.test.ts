import { describe, expect, it } from 'vitest';
import { world } from './helpers';
import { gradeFactor } from '../src/service';

describe('契約', () => {
  it('保険期間は 1 年(終了日を含む)。保険料は基準 × 等級の係数', async () => {
    const w = await world('2026-04-01T10:00:00');
    const p = await w.policy('2026-04-01', 10, 100000);
    expect(p).toMatchObject({ startOn: '2026-04-01', endOn: '2027-03-31', grade: 10, premium: Math.floor(100000 * gradeFactor(10)), number: 'PL-2026-00001', status: 'active' });
    expect(gradeFactor(10)).toBe(0.895);
    const leap = await w.policy('2027-02-28', 1);
    expect(leap.endOn).toBe('2028-02-27');
    expect((await w.op.post('/api/policies', { insured: 'x', startOn: '2026-04-01', grade: 21, basePremium: 100000 })).status).toBe(422);
  });
});

describe('解約', () => {
  it('短期料率で保険会社が受け取る分を引いた残りを返す。契約日当日の解約は 10%', async () => {
    const w = await world('2026-07-02T10:00:00');
    const p = await w.policy('2026-04-01', 10, 67039); // 年間保険料 60000 円ちょうどになる基準額に近い値
    const prem = p.premium;
    const r = await w.op.post(`/api/policies/${p.id}/cancel`, { on: '2026-07-02' });
    expect(r.body).toMatchObject({ status: 'cancelled', shortRate: 0.55, retained: Math.ceil(prem * 0.55), refund: prem - Math.ceil(prem * 0.55) });
    const q = await w.policy('2026-07-02', 10, 100000);
    expect((await w.op.post(`/api/policies/${q.id}/cancel`, { on: '2026-07-02' })).body.shortRate).toBe(0.10);
  });
  it('解約済みの契約には再度の解約も更新もできない。期間外の解約日は 422。満了日の翌日は返戻 0', async () => {
    const w = await world('2026-07-02T10:00:00');
    const p = await w.policy('2026-04-01');
    expect((await w.op.post(`/api/policies/${p.id}/cancel`, { on: '2026-03-31' })).status).toBe(422);
    expect((await w.op.post(`/api/policies/${p.id}/cancel`, { on: '2027-04-02' })).status).toBe(422);
    expect((await w.op.post(`/api/policies/${p.id}/cancel`, { on: '2027-04-01' })).body.refund).toBe(0);
    expect((await w.op.post(`/api/policies/${p.id}/cancel`, { on: '2026-08-01' })).status).toBe(409);
    expect((await w.op.post(`/api/policies/${p.id}/renew`, { basePremium: 100000 })).status).toBe(409);
  });
});

describe('更新', () => {
  it('無事故なら +1 等級。更新は満期の 60 日前から。翌日から 1 年の新しい契約ができ、旧契約は更新済み', async () => {
    const w = await world('2026-04-01T10:00:00');
    const p = await w.policy('2026-04-01', 10);
    const early = await w.op.post(`/api/policies/${p.id}/renew`, { basePremium: 100000 });
    expect(early.status).toBe(422);
    expect(early.body.error.details).toEqual({ from: '2027-01-30' });
    w.clock.set('2027-01-30T10:00:00');
    const n = await w.op.post(`/api/policies/${p.id}/renew`, { basePremium: 110000 });
    expect(n.status).toBe(201);
    expect(n.body).toMatchObject({ startOn: '2027-04-01', endOn: '2028-03-31', grade: 11, premium: Math.floor(110000 * gradeFactor(11)) });
    expect((await w.op.get(`/api/policies/${p.id}`)).body.status).toBe('renewed');
    expect((await w.op.post(`/api/policies/${p.id}/renew`, { basePremium: 110000 })).status).toBe(409);
  });
  it('事故で等級が下がる: 3 等級ダウン −3、ノーカウントのみは据え置き。期間外の事故は 422', async () => {
    const w = await world('2027-02-01T10:00:00');
    const a = await w.policy('2026-04-01', 10); const b = await w.policy('2026-04-01', 10, 100000, '佐藤');
    expect((await w.op.post(`/api/policies/${a.id}/claims`, { kind: 'three', occurredOn: '2026-09-01' })).status).toBe(200);
    expect((await w.op.post(`/api/policies/${a.id}/claims`, { kind: 'one', occurredOn: '2027-04-01' })).status).toBe(422);
    expect((await w.op.post(`/api/policies/${b.id}/claims`, { kind: 'nocount', occurredOn: '2026-09-01' })).status).toBe(200);
    expect((await w.op.post(`/api/policies/${a.id}/renew`, { basePremium: 100000 })).body.grade).toBe(7);
    expect((await w.op.post(`/api/policies/${b.id}/renew`, { basePremium: 100000 })).body.grade).toBe(10);
  });
  it('満期を過ぎると expired と見え、更新できない。満期が近い契約の一覧と CSV', async () => {
    const w = await world('2027-02-01T10:00:00');
    const a = await w.policy('2026-04-01'); await w.policy('2026-12-01', 10, 100000, '鈴木');
    expect((await w.op.get('/api/expiring')).body.map((p: any) => p.insured)).toEqual(['山田太郎']);
    expect((await w.op.get('/api/expiring.csv')).body).toContain('山田太郎,2027-03-31');
    w.clock.set('2027-04-01T10:00:00');
    expect((await w.op.get(`/api/policies/${a.id}`)).body.status).toBe('expired');
    expect((await w.op.post(`/api/policies/${a.id}/renew`, { basePremium: 100000 })).status).toBe(409);
  });
});
