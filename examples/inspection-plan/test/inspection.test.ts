import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('点検の記録と次回の期限', () => {
  it('期限内の点検は前回の期限から数える(周期がずれない)。遅れた点検は実施日から。早すぎる点検は実施日から', async () => {
    const w = await world(); const { A, C, D } = await w.seed();
    expect((await w.inspect(A, '2026-11-05')).body).toEqual({ nextDue: '2027-11-30', kind: 'on_time', reason: 'normal' }); // 期限 11/30 の 25 日前: 許容内
    expect((await w.inspect(C, '2026-11-09')).body).toEqual({ nextDue: '2027-05-09', kind: 'late', reason: 'normal' }); // 期限 10/20 を過ぎた: 実施日から 6 か月
    expect((await w.inspect(D, '2026-11-09')).body).toMatchObject({ nextDue: '2028-11-09', kind: 'early' }); // 期限 2027-06-01 の 30 日より前: 臨時の点検
  });
  it('判定 C は周期が半分、S は 14 日後に再点検', async () => {
    const w = await world(); const { A, B } = await w.seed();
    expect((await w.inspect(B, '2026-11-05', 'C')).body).toEqual({ nextDue: '2027-05-05', kind: 'on_time', reason: 'shortened' }); // 通常 2027-11-13 より近い
    expect((await w.inspect(A, '2026-11-09', 'S')).body).toEqual({ nextDue: '2026-11-23', kind: 'on_time', reason: 'follow_up' });
    expect((await w.inspect(A, '2026-11-09', 'A')).status).toBe(409); // 同じ日の二重登録
  });
  it('入力の誤り: 未来の実施日・前回より前の日・廃止した対象・存在しない対象・不正な判定・権限', async () => {
    const w = await world(); const { A } = await w.seed();
    expect((await w.inspect(A, '2026-11-10')).status).toBe(422);
    await w.inspect(A, '2026-11-05');
    expect((await w.inspect(A, '2026-11-01')).status).toBe(422);
    expect((await w.inspect(A, '2026-11-05', 'X')).status).toBe(422);
    expect((await w.inspect(999, '2026-11-05')).status).toBe(404);
    expect((await w.ins.post('/api/assets', { name: 'x', kind: 'x', intervalMonths: 12, nextDue: '2027-01-01' })).status).toBe(403);
    expect((await w.admin.post('/api/assets', { name: '橋A', kind: 'x', intervalMonths: 12, nextDue: '2027-01-01' })).status).toBe(409);
    expect((await w.admin.put(`/api/assets/${A}`, { retired: true })).status).toBe(200);
    expect((await w.inspect(A, '2026-11-06')).status).toBe(409);
  });
  it('点検の履歴と、期限・周期の変更の監査ログ', async () => {
    const w = await world(); const { A } = await w.seed();
    await w.inspect(A, '2026-11-05', 'B');
    expect((await w.ins.get(`/api/assets/${A}/inspections`)).body).toEqual([{ doneOn: '2026-11-05', grade: 'B', notes: null, dueBefore: '2026-11-30', dueAfter: '2027-11-30', kind: 'on_time', reason: 'normal' }]);
    const log = w.db.prepare("SELECT old_values, new_values FROM audit_log WHERE table_name = 'assets' AND action = 'update'").get() as any;
    expect(JSON.parse(log.old_values).next_due).toBe('2026-11-30'); expect(JSON.parse(log.new_values).next_due).toBe('2027-11-30');
  });
});

describe('期限の状況', () => {
  it('超過・近い対象を、判定が重い順・期限が近い順に。余裕のある対象は出ない', async () => {
    const w = await world(); const { A, B } = await w.seed();
    const d = (await w.ins.get('/api/dashboard')).body;
    expect(d.counts).toEqual({ ok: 1, soon: 2, overdue: 1 });
    expect(d.attention.map((x: any) => [x.name, x.state, x.daysUntil])).toEqual([['トンネルC', 'overdue', -20], ['橋B', 'soon', 4], ['橋A', 'soon', 21]]);
    // 橋B に S 判定 → 14 日後(11/23)に再点検。橋A に C 判定 → 次回は 2027-05-09(余裕あり)
    await w.inspect(B, '2026-11-09', 'S'); // 橋B 次回 11/23
    await w.inspect(A, '2026-11-09', 'C');
    const d2 = (await w.ins.get('/api/dashboard?asOf=2026-11-24')).body;
    expect(d2.attention.map((x: any) => [x.name, x.state, x.lastGrade])).toEqual([['橋B', 'overdue', 'S'], ['トンネルC', 'overdue', null]]); // 超過の中では判定が重い順
    expect((await w.ins.get('/api/dashboard?asOf=2026-13-01')).status).toBe(422);
  });
});

describe('作業計画(平準化)', () => {
  it('1 日 1 件まで・土日祝を除いて、期限の近い順に最も早い稼働日へ。期限を過ぎた分は overflow', async () => {
    const w = await world(); const { C } = await w.seed();
    const r = (await w.admin.post('/api/plans', { from: '2026-11-09', to: '2026-11-30', capacityPerDay: 1 })).body;
    expect(r.items.map((x: any) => [x.name, x.plannedOn, x.overflow])).toEqual([['トンネルC', '2026-11-09', true], ['橋B', '2026-11-10', false], ['橋A', '2026-11-11', false]]);
    expect(r.overflow).toBe(1);
    expect((await w.ins.get('/api/plans?from=2026-11-09&to=2026-11-30')).body.map((x: any) => x.plannedOn)).toEqual(['2026-11-09', '2026-11-10', '2026-11-11']);
    await w.inspect(C, '2026-11-09'); // 点検したら計画は外れる
    expect((await w.ins.get('/api/plans?from=2026-11-09&to=2026-11-30')).body.map((x: any) => x.name)).toEqual(['橋B', '橋A']);
  });
  it('土日をまたぐ: 金曜に枠が埋まれば次は月曜。上限 2 件。CSV は管理者の計画を出力', async () => {
    const w = await world();
    for (let k = 0; k < 5; k++) await w.asset(`橋${k}`, '2026-11-13');
    const r = (await w.admin.post('/api/plans', { from: '2026-11-12', to: '2026-11-30', capacityPerDay: 2 })).body;
    expect(r.items.map((x: any) => x.plannedOn)).toEqual(['2026-11-12', '2026-11-12', '2026-11-13', '2026-11-13', '2026-11-16']);
    expect(r.items[4]).toMatchObject({ overflow: true }); // 11/13 の期限に間に合わず月曜
    const csv = (await w.ins.get('/api/plans.csv?from=2026-11-12&to=2026-11-30')).body as string;
    expect(csv).toContain('2026-11-16,橋4,橋梁,2026-11-13');
    expect((await w.ins.post('/api/plans', { from: '2026-11-09', to: '2026-11-30', capacityPerDay: 1 })).status).toBe(403);
    expect((await w.admin.post('/api/plans', { from: '2026-11-30', to: '2026-11-09', capacityPerDay: 1 })).status).toBe(422);
    expect((await w.admin.post('/api/plans', { from: '2026-11-09', to: '2026-11-30', capacityPerDay: 0 })).status).toBe(422);
  });
});
