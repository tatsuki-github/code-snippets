import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('請求', () => {
  it('基本料 + データ超過 + 通話料。通話は 1 通話ごとに 30 秒へ切り上げ(61 秒は 66 円)', async () => {
    const w = await world('2026-12-05T10:00:00');
    const s = await w.subscribe('standard', '2026-08-01');
    await w.data(s, '2026-11', 21500); // 20000MB 込み → 1500MB 超過 × 1 円
    await w.op.post(`/api/subscribers/${s}/calls`, { startedOn: '2026-11-03', seconds: 61 });
    await w.op.post(`/api/subscribers/${s}/calls`, { startedOn: '2026-11-04', seconds: 30 });
    await w.op.post(`/api/subscribers/${s}/calls`, { startedOn: '2026-12-01', seconds: 600 }); // 12 月分
    expect((await w.op.post('/api/billing/2026-11')).body).toEqual({ month: '2026-11', created: 1 });
    expect((await w.op.get(`/api/subscribers/${s}/invoices/2026-11`)).body).toEqual({ number: 'IV-202612-00001', month: '2026-11', planId: 'standard', base: 2800, dataOverage: 1500, calls: 88, total: 4388, capped: false });
  });
  it('ライトは超過 0.5 円/MB(端数は切り捨て)。スタンダードは基本料 + 超過が 6000 円で頭打ち', async () => {
    const w = await world('2026-12-05T10:00:00');
    const light = await w.subscribe('light', '2026-08-01'); const std = await w.subscribe('standard', '2026-08-01', '佐藤');
    await w.data(light, '2026-11', 5001); // 2001MB 超過 → 1000.5 → 1000 円
    await w.data(std, '2026-10', 22000); await w.data(std, '2026-11', 90000);
    await w.op.post('/api/billing/2026-10'); await w.op.post('/api/billing/2026-11');
    expect((await w.op.get(`/api/subscribers/${light}/invoices/2026-11`)).body).toMatchObject({ dataOverage: 1000, total: 2000, capped: false });
    expect((await w.op.get(`/api/subscribers/${std}/invoices/2026-10`)).body).toMatchObject({ dataOverage: 2000, total: 4800, capped: false });
    expect((await w.op.get(`/api/subscribers/${std}/invoices/2026-11`)).body).toMatchObject({ dataOverage: 3200, total: 6000, capped: true });
  });
  it('同じ月は二重に請求しない。終わっていない月は 422。請求済みの月の使用量は変えられない', async () => {
    const w = await world('2026-12-05T10:00:00');
    const s = await w.subscribe('standard', '2026-08-01');
    expect((await w.op.post('/api/billing/2026-12')).status).toBe(422);
    expect((await w.op.post('/api/billing/2026-11')).body.created).toBe(1);
    expect((await w.op.post('/api/billing/2026-11')).body.created).toBe(0);
    expect((await w.data(s, '2026-11', 100)).status).toBe(409);
    expect((await w.op.post(`/api/subscribers/${s}/calls`, { startedOn: '2026-11-30', seconds: 10 })).status).toBe(409);
    expect((await w.data(s, '2027-01', 1)).status).toBe(422);
  });
  it('月の途中の開始は基本料を日割り(含まれる使用量は日割りしない)', async () => {
    const w = await world('2026-12-05T10:00:00');
    const s = await w.subscribe('standard', '2026-11-16'); // 11/16〜11/30 = 15 日 / 30 日
    await w.op.post('/api/billing/2026-11');
    expect((await w.op.get(`/api/subscribers/${s}/invoices/2026-11`)).body).toMatchObject({ base: 1400, total: 1400 });
  });
});

describe('プラン変更と提案', () => {
  it('プランの変更は翌月の請求から。その月までは元のプラン', async () => {
    const w = await world('2026-11-20T10:00:00');
    const s = await w.subscribe('standard', '2026-08-01');
    expect((await w.op.post(`/api/subscribers/${s}/plan`, { planId: 'light' })).body).toEqual({ planId: 'light', effectiveMonth: '2026-12' });
    expect((await w.op.post(`/api/subscribers/${s}/plan`, { planId: 'zzz' })).status).toBe(422);
    w.clock.set('2027-01-05T10:00:00');
    await w.op.post('/api/billing/2026-11'); await w.op.post('/api/billing/2026-12');
    expect((await w.op.get(`/api/subscribers/${s}/invoices/2026-11`)).body.planId).toBe('standard');
    expect((await w.op.get(`/api/subscribers/${s}/invoices/2026-12`)).body).toMatchObject({ planId: 'light', base: 1000 });
  });
  it('直近の使い方で最も安いプランを提案する。いまが最安ならそう答える', async () => {
    const w = await world('2026-12-05T10:00:00');
    const s = await w.subscribe('standard', '2026-08-01');
    for (const [m, mb] of [['2026-09', 2000], ['2026-10', 2500], ['2026-11', 1800]] as const) await w.data(s, m, mb);
    const r = (await w.op.get(`/api/subscribers/${s}/recommendation?months=3`)).body;
    expect(r.ranked[0]).toMatchObject({ id: 'light', total: 3000 });
    expect(r.current).toMatchObject({ id: 'standard', total: 8400 });
    expect(r.advice).toBe('直近 3 か月の使い方なら「ライト(3GB)」が月平均 1800 円お得です。');
    const heavy = await w.subscribe('max', '2026-08-01', '佐藤');
    for (const m of ['2026-09', '2026-10', '2026-11']) await w.data(heavy, m, 90000);
    expect((await w.op.get(`/api/subscribers/${heavy}/recommendation`)).body.advice).toBe('いまの「マックス(使い放題)」がいちばんお得です。');
    const none = await w.subscribe('light', '2026-08-01', '新規');
    expect((await w.op.get(`/api/subscribers/${none}/recommendation`)).status).toBe(422);
  });
});
