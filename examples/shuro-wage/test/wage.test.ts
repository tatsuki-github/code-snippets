import { describe, expect, it } from 'vitest';
import { world } from './helpers';
import { maxUseDays } from '../src/service';

describe('出席', () => {
  it('利用日数の上限は月の日数 − 8 日。同じ日の更新は日数を増やさない。0 分は欠席(削除)', async () => {
    expect([maxUseDays('2026-11'), maxUseDays('2026-10'), maxUseDays('2028-02'), maxUseDays('2027-02')]).toEqual([22, 23, 21, 20]);
    const w = await world('2026-11-30T18:00:00');
    const a = await w.member('A');
    for (let d = 1; d <= 22; d++) expect((await w.attend(a, `2026-11-${String(d).padStart(2, '0')}`, 300)).status).toBe(200);
    const over = await w.attend(a, '2026-11-23', 300);
    expect(over.status).toBe(409);
    expect(over.body.error.details).toEqual({ used: 22, max: 22 });
    expect((await w.attend(a, '2026-11-22', 360)).status).toBe(200); // 同じ日の訂正は可
    expect((await w.attend(a, '2026-11-22', 0)).status).toBe(200); // 欠席に訂正
    expect((await w.attend(a, '2026-11-23', 300)).status).toBe(200); // 1 日空いたので追加できる
  });
  it('未来の日付は 422。作業時間が 12 時間を超えると 422', async () => {
    const w = await world('2026-11-09T18:00:00');
    const a = await w.member('A');
    expect((await w.attend(a, '2026-11-10', 300)).status).toBe(422);
    expect((await w.attend(a, '2026-11-09', 721)).status).toBe(422);
    expect((await w.op.put('/api/members/999/attendance', { date: '2026-11-09', minutes: 60 })).status).toBe(404);
  });
});

describe('月次の締め', () => {
  it('工賃のプール = 収入 − 経費。作業時間に比例、最低工賃月額 3,000 円、10 円単位。端数は来月へ繰り越す', async () => {
    const w = await world('2026-11-30T18:00:00');
    const [a, b, c] = [await w.member('田中'), await w.member('佐藤'), await w.member('鈴木')];
    // 作業時間(分): 田中 9600、佐藤 4800、鈴木 300
    for (let d = 1; d <= 20; d++) { const day = `2026-11-${String(d).padStart(2, '0')}`; await w.attend(a, day, 480); await w.attend(b, day, 240); }
    await w.attend(c, '2026-11-02', 300);
    await w.entry('2026-11', 'income', 70005); await w.entry('2026-11', 'expense', 18000); // プール 52005
    const r = await w.op.post('/api/months/2026-11/close');
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ income: 70005, expense: 18000, pool: 52005, shortfall: 0, carryover: 5, paid: 52000 });
    expect(r.body.wages.map((x: any) => [x.name, x.amount])).toEqual([['田中', 32670], ['佐藤', 16330], ['鈴木', 3000]]);
    expect(r.body.wages.every((x: any) => x.amount % 10 === 0)).toBe(true);
    // 翌月: 繰り越した 5 円がプールに入る
    w.clock.set('2026-12-31T18:00:00');
    await w.attend(a, '2026-12-01', 300);
    await w.entry('2026-12', 'income', 5000);
    expect((await w.op.post('/api/months/2026-12/close')).body).toMatchObject({ pool: 5005, carryover: 5, paid: 5000 });
  });
  it('プールが足りなければ全員を最低工賃にして、事業所が補填する額を記録する。赤字は 0', async () => {
    const w = await world('2026-11-30T18:00:00');
    const [a, b] = [await w.member('A'), await w.member('B')];
    await w.attend(a, '2026-11-02', 300); await w.attend(b, '2026-11-02', 300);
    await w.entry('2026-11', 'income', 4000); await w.entry('2026-11', 'expense', 9000);
    const r = await w.op.post('/api/months/2026-11/close');
    expect(r.body).toMatchObject({ pool: 0, shortfall: 6000, paid: 6000 });
  });
  it('締めたあとは出席・収支を変えられず、再度の締めも 409。先の月は締められない', async () => {
    const w = await world('2026-11-30T18:00:00');
    const a = await w.member('A');
    await w.attend(a, '2026-11-02', 300);
    await w.entry('2026-11', 'income', 5000);
    expect((await w.op.post('/api/months/2026-12/close')).status).toBe(422);
    expect((await w.op.post('/api/months/2026-11/close')).status).toBe(201);
    expect((await w.op.post('/api/months/2026-11/close')).status).toBe(409);
    expect((await w.attend(a, '2026-11-03', 300)).status).toBe(409);
    expect((await w.entry('2026-11', 'income', 1)).status).toBe(409);
    expect((await w.op.post('/api/months/2026-1/close')).status).toBe(422);
  });
  it('支払い一覧 CSV と、未締めの月は 404', async () => {
    const w = await world('2026-11-30T18:00:00');
    const a = await w.member('田中');
    await w.attend(a, '2026-11-02', 300);
    await w.entry('2026-11', 'income', 5000);
    expect((await w.op.get('/api/months/2026-11')).status).toBe(404);
    await w.op.post('/api/months/2026-11/close');
    expect((await w.op.get('/api/months/2026-11/payments.csv')).body).toContain('田中,5000');
  });
});

describe('平均工賃月額', () => {
  it('年度(4 月〜翌年 3 月)の締め済みの月だけで、工賃総額 ÷ 延べ利用者数', async () => {
    const w = await world('2026-04-30T18:00:00');
    const [a, b] = [await w.member('A'), await w.member('B')];
    await w.attend(a, '2026-04-02', 300); await w.attend(b, '2026-04-02', 300);
    await w.entry('2026-04', 'income', 20000);
    await w.op.post('/api/months/2026-04/close'); // 2 人で 20,000
    w.clock.set('2026-05-31T18:00:00');
    await w.attend(a, '2026-05-06', 300);
    await w.entry('2026-05', 'income', 10000);
    await w.op.post('/api/months/2026-05/close'); // 1 人で 10,000
    const r = (await w.op.get('/api/reports/average-wage?fiscalYear=2026')).body;
    expect(r).toMatchObject({ closedMonths: ['2026-04', '2026-05'], totalWages: 30000, personMonths: 3, averageMonthlyWage: 10000 });
    expect((await w.op.get('/api/reports/average-wage?fiscalYear=2025')).body).toMatchObject({ closedMonths: [], averageMonthlyWage: 0 });
    expect((await w.op.get('/api/reports/average-wage')).status).toBe(422);
  });
});
