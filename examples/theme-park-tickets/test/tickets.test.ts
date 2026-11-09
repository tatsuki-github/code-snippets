import { describe, expect, it } from 'vitest';
import { world } from './helpers';

const ADULT = '1990-05-05'; const CHILD = '2018-04-01'; const INFANT = '2025-01-01'; const SENIOR = '1950-03-03';

describe('料金', () => {
  it('年末年始(peak)の 52 日前に購入: 前売 10% 引き(10 円未満切り捨て)。幼児は無料。消費税は税込の内訳', async () => {
    const w = await world();
    const r = (await w.clerk.post('/api/quote', { date: '2026-12-31', births: [ADULT, CHILD, INFANT, SENIOR] })).body;
    expect(r.guests.map((g: any) => [g.category, g.base, g.discountPct, g.price])).toEqual([['adult', 8900, 10, 8010], ['child', 5300, 10, 4770], ['infant', 0, 10, 0], ['senior', 8300, 10, 7470]]);
    expect(r).toMatchObject({ rank: 'peak', total: 20250, tax: 1840 }); // 20,250 × 10/110 = 1,840.9 → 切り捨て
  });
  it('直前の購入は割引なし(平日 low)。前売の段: 30 日前 10%・7 日前 5%・6 日前は 0%', async () => {
    const w = await world();
    expect((await w.clerk.post('/api/quote', { date: '2026-11-12', births: [ADULT, ADULT] })).body).toMatchObject({ rank: 'low', total: 14800 }); // 3 日前
    const q = async (date: string) => (await w.clerk.post('/api/quote', { date, births: [ADULT] })).body.guests[0];
    expect(await q('2026-12-09')).toMatchObject({ rank: 'low', discountPct: 10 }); // ちょうど 30 日前(水)
    expect(await q('2026-12-08')).toMatchObject({ discountPct: 5 }); // 29 日前
    expect(await q('2026-11-16')).toMatchObject({ discountPct: 5 }); // 7 日前
    expect(await q('2026-11-15')).toMatchObject({ discountPct: 0, rank: 'normal' }); // 6 日前(日)
  });
  it('年齢は来園日の前日に 1 つ上がる(誕生日の前日): 来園日が 12 歳の誕生日の前日なら大人料金', async () => {
    const w = await world();
    const cat = async (birth: string, date = '2026-11-12') => (await w.clerk.post('/api/quote', { date, births: [ADULT, birth] })).body.guests[1].category;
    expect(await cat('2014-11-13')).toBe('adult'); // 11/13 が誕生日 → 前日の 11/12 に 12 歳
    expect(await cat('2014-11-14')).toBe('child'); // 11 歳
    expect(await cat('2023-11-13')).toBe('child'); // 3 歳
    expect(await cat('2023-11-14')).toBe('infant');
    expect((await w.clerk.post('/api/quote', { date: '2026-11-12', births: ['2026-11-13'] })).status).toBe(422); // 来園日より後の生まれ
  });
  it('休園日・過去・180 日より先は購入できない。幼児だけの購入は不可', async () => {
    const w = await world();
    expect((await w.buy('2026-11-10', [ADULT])).status).toBe(409);
    expect((await w.buy('2026-11-08', [ADULT])).status).toBe(422);
    expect((await w.buy('2027-05-09', [ADULT])).status).toBe(422);
    expect((await w.buy('2027-05-08', [ADULT])).status).toBe(201);
    expect((await w.buy('2026-11-12', [INFANT])).status).toBe(422);
  });
});

describe('定員', () => {
  it('定員 3 人: 超える購入は 409(残りを返す)。幼児は定員に数えない。上書きで増やせる', async () => {
    const w = await world();
    await w.cfg({ defaultCapacity: 3 });
    expect((await w.buy('2026-11-12', [ADULT, ADULT])).status).toBe(201);
    const full = await w.buy('2026-11-12', [ADULT, ADULT]);
    expect(full.status).toBe(409); expect(full.body.error.details).toEqual({ remaining: 1 });
    expect((await w.buy('2026-11-12', [ADULT, INFANT, INFANT])).status).toBe(201); // 大人 1 人 + 幼児 2 人(定員 3 に収まる)
    expect((await w.buy('2026-11-12', [ADULT])).status).toBe(409);
    expect((await w.clerk.put('/api/capacity', { date: '2026-11-12', capacity: 10 })).status).toBe(403);
    await w.admin.put('/api/capacity', { date: '2026-11-12', capacity: 10 });
    expect((await w.buy('2026-11-12', [ADULT])).status).toBe(201);
    expect((await w.clerk.get('/api/dates?from=2026-11-09&to=2026-11-12')).body.map((d: any) => [d.date, d.rank, d.adultPrice, d.remaining])).toEqual([
      ['2026-11-09', 'low', 7400, 3], ['2026-11-10', 'closed', null, 0], ['2026-11-11', 'low', 7400, 3], ['2026-11-12', 'low', 7400, 6]]);
  });
  it('取り消すと定員が戻る。期間の逆・62 日を超える一覧は 422', async () => {
    const w = await world();
    await w.cfg({ defaultCapacity: 2 });
    const id = (await w.buy('2026-11-12', [ADULT, ADULT])).body.id;
    expect((await w.buy('2026-11-12', [ADULT])).status).toBe(409);
    await w.clerk.post(`/api/orders/${id}/cancel`, {});
    expect((await w.buy('2026-11-12', [ADULT])).status).toBe(201);
    expect((await w.clerk.get('/api/dates?from=2026-11-12&to=2026-11-09')).status).toBe(422);
    expect((await w.clerk.get('/api/dates?from=2026-11-01&to=2027-01-31')).status).toBe(422);
  });
});

describe('取り消しと返金', () => {
  it('来園の 7 日前まで 100%、3〜6 日前は 50%、2 日前以降は 0%。来園日を過ぎたら不可・二重の取り消しは不可', async () => {
    const w = await world();
    const mk = async (date: string) => (await w.buy(date, [ADULT])).body;
    const a = await mk('2026-11-16'); const b = await mk('2026-11-16'); const c = await mk('2026-11-16');
    expect((await w.clerk.post(`/api/orders/${a.id}/cancel`, {})).body).toMatchObject({ daysBefore: 7, refundPct: 100, refund: a.total });
    w.clock.set('2026-11-13T09:00:00');
    expect((await w.clerk.post(`/api/orders/${b.id}/cancel`, {})).body).toMatchObject({ daysBefore: 3, refundPct: 50, refund: Math.floor(b.total / 2) });
    w.clock.set('2026-11-14T09:00:00');
    expect((await w.clerk.post(`/api/orders/${c.id}/cancel`, {})).body).toMatchObject({ daysBefore: 2, refundPct: 0, refund: 0 });
    expect((await w.clerk.post(`/api/orders/${c.id}/cancel`, {})).status).toBe(409);
    const d = await mk('2026-11-16'); w.clock.set('2026-11-17T09:00:00');
    expect((await w.clerk.post(`/api/orders/${d.id}/cancel`, {})).status).toBe(409);
    expect((await w.clerk.post('/api/orders/999/cancel', {})).status).toBe(404);
    expect((w.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE table_name = 'orders'").get() as any).n).toBe(3);
  });
});

describe('年間パス', () => {
  it('利用できないランク(high・peak)の日は不可。期間外・同じ日の二重入場も不可。入場は定員に数える', async () => {
    const w = await world();
    const pass = (await w.clerk.post('/api/passes', { holder: '山田', validFrom: '2026-11-01', validTo: '2027-10-31' })).body.id;
    expect((await w.clerk.post(`/api/passes/${pass}/entry`, {})).body).toMatchObject({ date: '2026-11-09', rank: 'low' });
    expect((await w.clerk.post(`/api/passes/${pass}/entry`, {})).status).toBe(409); // 二重
    w.clock.set('2026-11-23T09:00:00'); // 祝日 = high
    expect((await w.clerk.post(`/api/passes/${pass}/entry`, {})).status).toBe(409);
    w.clock.set('2026-12-31T09:00:00'); // peak
    expect((await w.clerk.post(`/api/passes/${pass}/entry`, {})).body.error.message).toContain('peak');
    w.clock.set('2026-11-11T09:00:00');
    const old = (await w.clerk.post('/api/passes', { holder: '佐藤', validFrom: '2026-01-01', validTo: '2026-10-31' })).body.id;
    expect((await w.clerk.post(`/api/passes/${old}/entry`, {})).status).toBe(409); // 期間外
    expect((await w.clerk.post('/api/passes/999/entry', {})).status).toBe(404);
    expect((await w.clerk.post('/api/passes', { holder: 'x', validFrom: '2026-11-02', validTo: '2026-11-01' })).status).toBe(422);
    // 定員 2: パスの入場 1 件 + 購入 2 人は超過
    await w.cfg({ defaultCapacity: 2 });
    await w.clerk.post(`/api/passes/${pass}/entry`, {}); // 11/11 の入場
    expect((await w.buy('2026-11-11', [ADULT, ADULT])).status).toBe(409);
    expect((await w.buy('2026-11-11', [ADULT])).status).toBe(201);
  });
});

describe('設定', () => {
  it('設定は管理者だけ。料金表にないランク・逆の期間は 422。変更は監査ログに残る', async () => {
    const w = await world();
    const body = (await w.admin.get('/api/settings')).body;
    expect((await w.clerk.put('/api/settings', body)).status).toBe(403);
    expect((await w.admin.put('/api/settings', { ...body, calendar: { ...body.calendar, weekdayRank: 'unknown' } })).status).toBe(422);
    expect((await w.admin.put('/api/settings', { ...body, calendar: { ...body.calendar, seasons: [{ from: '2026-12-02', to: '2026-12-01', rank: 'peak' }] } })).status).toBe(422);
    expect((w.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE table_name = 'settings'").get() as any).n).toBe(1); // world() の初期設定の 1 回
  });
});
