import { describe, expect, it } from 'vitest';
import { world } from './helpers';

// 現在: 2026-11-30(月)。比較用に 2025 年の同じ月にもデータを入れる
describe('日報の提出', () => {
  it('同じ日は上書き。未来の日付は 422。提出が翌営業日を過ぎていれば late', async () => {
    const w = await world('2026-11-12T10:00:00');
    const b = await w.branch('熊本支店');
    expect((await w.report(b, '2026-11-09', 1000)).body).toEqual({ date: '2026-11-09', updated: false, late: true }); // 月曜の分を木曜に提出 → 期限は火曜 → 遅れ
    expect((await w.report(b, '2026-11-11', 500)).body.late).toBe(false); // 水曜の分を木曜(翌営業日)に
    expect((await w.report(b, '2026-11-11', 700)).body).toEqual({ date: '2026-11-11', updated: true, late: false });
    expect((await w.report(b, '2026-11-13', 1)).status).toBe(422);
    expect((w.db.prepare('SELECT sales FROM reports WHERE date = ?').get('2026-11-11') as any).sales).toBe(700);
  });
  it('金曜の分の期限は翌営業日(月曜)。祝日をまたぐ(11/20 金の分は 11/24 火: 11/23 が祝日)', async () => {
    const w = await world('2026-11-24T10:00:00');
    const b = await w.branch('熊本支店');
    expect((await w.report(b, '2026-11-20', 1)).body.late).toBe(false);
    w.clock.set('2026-11-25T10:00:00');
    expect((await w.report(b, '2026-11-19', 1)).body.late).toBe(true);
  });
});

describe('ダッシュボード', () => {
  const feed = async (w: Awaited<ReturnType<typeof world>>, b: number, year: number, sales: number) => {
    for (let d = 1; d <= 30; d++) {
      const date = `${year}-11-${String(d).padStart(2, '0')}`;
      w.clock.set(`2026-11-30T23:00:00`);
      await w.report(b, date, sales);
    }
  };
  it('当月の合計を、各日の前年同曜日(364 日前)の合計と比べる。増減率は小数 1 桁', async () => {
    const w = await world('2026-11-30T23:00:00');
    const b = await w.branch('熊本支店');
    await feed(w, b, 2026, 1200);
    // 前年は 11/1〜11/30 の各日の 364 日前 = 2025-11-02〜2025-12-01 のうち 2025-11 内の分だけ(12/1 は入れていない)
    for (let d = 2; d <= 30; d++) await w.report(b, `2025-11-${String(d).padStart(2, '0')}`, 1000);
    const r = (await w.op.get('/api/dashboard?month=2026-11&compare=yoy-weekday')).body;
    expect(r).toMatchObject({ current: 36000, previous: 29000, diff: 7000, pct: 24.1, through: '2026-11-30' });
    expect(r.branches[0]).toMatchObject({ name: '熊本支店', current: 36000, previous: 29000 });
  });
  it('前年の実績が無ければ増減率は null(0 で割らない)。前月同日の比較', async () => {
    const w = await world('2026-11-30T23:00:00');
    const b = await w.branch('熊本支店');
    await feed(w, b, 2026, 1000);
    expect((await w.op.get('/api/dashboard?month=2026-11&compare=yoy-date')).body).toMatchObject({ previous: 0, pct: null, diff: 30000 });
    for (let d = 1; d <= 30; d++) await w.report(b, `2026-10-${String(d).padStart(2, '0')}`, 500);
    expect((await w.op.get('/api/dashboard?month=2026-11&compare=mom')).body).toMatchObject({ previous: 15000, pct: 100 });
  });
  it('提出率と拠点ごとの未提出の営業日数(祝日・土日は求めない)。月の途中はきょうまで', async () => {
    const w = await world('2026-11-13T23:00:00');
    const a = await w.branch('熊本'); const c = await w.branch('福岡');
    for (const d of ['02', '04', '05', '06', '09', '10', '11', '12', '13']) await w.report(a, `2026-11-${d}`, 100); // 11/3 は祝日。11/2〜11/13 の営業日 9 日をすべて
    for (const d of ['02', '04']) await w.report(c, `2026-11-${d}`, 100);
    const r = (await w.op.get('/api/dashboard?month=2026-11&compare=wow')).body;
    expect(r.through).toBe('2026-11-13');
    expect(r.branches.map((x: any) => [x.name, x.missingDays])).toEqual([['熊本', 0], ['福岡', 7]]);
    expect(r.submissionRate).toBe(Math.round(((18 - 7) / 18) * 1000) / 10); // 営業日 9 日 × 2 拠点
    expect((await w.op.get('/api/dashboard?month=2026-12&compare=mom')).status).toBe(422);
    expect((await w.op.get('/api/dashboard?month=2026-11&compare=bad')).status).toBe(422);
    expect((await w.op.get('/api/dashboard.csv?month=2026-11&compare=wow')).body).toContain('福岡,九州,200,');
  });
});

describe('時系列と未提出', () => {
  it('週(月曜はじまり)・月・会計四半期に集計。拠点で絞れる', async () => {
    const w = await world('2026-11-13T23:00:00');
    const a = await w.branch('熊本'); const c = await w.branch('福岡');
    await w.report(a, '2026-11-02', 10); await w.report(a, '2026-11-04', 20); await w.report(c, '2026-11-04', 5); await w.report(a, '2026-11-09', 7);
    const wk = (await w.op.get('/api/series?by=week&from=2026-11-01&to=2026-11-15')).body;
    expect(wk.map((b: any) => [b.key, b.total, b.days])).toEqual([['2026-11-02', 35, 2], ['2026-11-09', 7, 1]]);
    expect((await w.op.get(`/api/series?by=week&from=2026-11-01&to=2026-11-15&branchId=${c}`)).body.map((b: any) => b.total)).toEqual([5]);
    expect((await w.op.get('/api/series?by=quarter&from=2026-10-01&to=2026-12-31')).body[0]).toMatchObject({ key: 'FY2026-Q3', total: 42 });
    expect((await w.op.get('/api/series?by=week&from=2026-11-15&to=2026-11-01')).status).toBe(422);
  });
  it('拠点の未提出の営業日と提出遅れの日', async () => {
    const w = await world('2026-11-16T10:00:00');
    const a = await w.branch('熊本');
    await w.report(a, '2026-11-09', 1); // 月曜の分を月曜の翌週に提出 = 遅れ(期限は 11/10)
    w.clock.set('2026-11-16T12:00:00');
    await w.report(a, '2026-11-10', 1); // 火曜の分を翌週月曜 = 遅れ(期限 11/11)
    const r = (await w.op.get(`/api/branches/${a}/missing?from=2026-11-09&to=2026-11-16`)).body;
    expect(r.missing).toEqual(['2026-11-11', '2026-11-12', '2026-11-13', '2026-11-16']);
    expect(r.late).toEqual(['2026-11-09', '2026-11-10']);
  });
});
