import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('次回のリコール', () => {
  it('前回来院の n か月後。休診(日曜・木曜と祝日)なら次の診療日。間隔は患者ごと', async () => {
    const w = await world();
    const a = await w.patient('山田'); const b = await w.patient('佐藤', { intervalMonths: 3 }); const c = await w.patient('鈴木');
    expect((await w.visit(a, '2026-08-31')).body.nextRecall).toBe('2027-03-01'); // 2027-02-28 は日曜
    expect((await w.visit(b, '2026-08-05')).body.nextRecall).toBe('2026-11-06'); // 3 か月後の 11/5 は木曜 → 金曜
    expect((await w.visit(c, '2026-05-07')).body.nextRecall).toBe('2026-11-07'); // 土曜は診療日
    // 祝日(11/23 月)をまたぐ: 2026-05-23 の 6 か月後は 11/23(祝) → 11/24(火)
    const d = await w.patient('高橋');
    expect((await w.visit(d, '2026-05-23')).body.nextRecall).toBe('2026-11-24');
    // 休診の曜日を変えると目安日も変わる(火曜休診・祝日は診療): 11/23(月・祝)がそのまま診療日になる
    await w.admin.put('/api/settings/closed-days', { weekdays: [2], closedOnHolidays: false });
    const e = await w.patient('伊藤');
    expect((await w.visit(e, '2026-05-23')).body.nextRecall).toBe('2026-11-23');
    expect((await w.admin.put('/api/settings/closed-days', { weekdays: [0, 1, 2, 3, 4, 5, 6] })).status).toBe(422);
    expect((await w.staff.put('/api/settings/closed-days', { weekdays: [0] })).status).toBe(403);
  });
  it('入力の誤り: 電話番号・未来の来院日・同じ日の二重登録・重複する患者', async () => {
    const w = await world();
    expect((await w.staff.post('/api/patients', { name: 'x', phone: '12345' })).status).toBe(422);
    const a = await w.patient('山田');
    expect((await w.staff.post('/api/patients', { name: '山田', phone: '09000001000' })).status).toBe(409); // ハイフンの有無は同じ番号
    expect((await w.staff.post('/api/patients', { name: '山田', phone: '０９０－０００１－０００' })).status).toBe(422);
    expect((await w.visit(a, '2026-11-10')).status).toBe(422);
    expect((await w.visit(a, '2026-08-01')).status).toBe(201);
    expect((await w.visit(a, '2026-08-01')).status).toBe(409);
    expect((await w.visit(999, '2026-08-01')).status).toBe(404);
  });
});

describe('リコールの一覧', () => {
  async function seeded() {
    const w = await world('2026-11-09T09:00:00');
    const A = await w.patient('A:まだ'); await w.visit(A, '2026-08-31');       // 目安日 2027-03-01
    const B = await w.patient('B:猶予内'); await w.visit(B, '2026-05-01');     // 11/1 は日曜 → 11/2
    const C = await w.patient('C:過ぎた'); await w.visit(C, '2025-12-01');     // 2026-06-01
    const D = await w.patient('D:失効'); await w.visit(D, '2025-01-10');       // 2025-07-11 → 12 か月後の 2026-07-11 を過ぎた
    const F = await w.patient('F:案内の時期'); await w.visit(F, '2026-05-20'); // 2026-11-20
    const E = await w.patient('E:連絡拒否'); await w.visit(E, '2025-12-01'); await w.admin.put(`/api/patients/${E}`, { optOut: true });
    await w.patient('G:来院なし');
    return { w, A, B, C, D, E, F };
  }
  it('過ぎた順(過ぎた → 猶予内 → 案内の時期)に並ぶ。まだ・失効・来院なしは出ない', async () => {
    const { w } = await seeded();
    const r = (await w.staff.get('/api/recalls')).body;
    expect(r.map((x: any) => [x.name, x.state, x.dueDate])).toEqual([
      ['C:過ぎた', 'overdue', '2026-06-01'], ['E:連絡拒否', 'overdue', '2026-06-01'], ['B:猶予内', 'due', '2026-11-02'], ['F:案内の時期', 'remind', '2026-11-20'],
    ]);
    expect(r[0]).toMatchObject({ daysUntil: -161, contactable: true, contactOn: '2026-11-09', attempts: 0 });
    expect(r[1]).toMatchObject({ contactable: false, reason: 'opt_out' });
    expect((await w.staff.get('/api/recalls?states=lapsed')).body.map((x: any) => x.name)).toEqual(['D:失効']);
    expect((await w.staff.get('/api/recalls?states=lapsed,bad')).status).toBe(422);
    expect((await w.staff.get('/api/recalls?asOf=2027-02-20&states=remind')).body.map((x: any) => x.name)).toEqual(['A:まだ']);
    expect((await w.staff.get('/api/recalls?asOf=2027-2-20')).status).toBe(422);
  });
  it('連絡の記録: 次の連絡は 14 日あける。3 回で打ち止め。連絡拒否の患者には記録できない。来院すれば一覧から消える', async () => {
    const { w, C, E } = await seeded();
    expect((await w.staff.post(`/api/patients/${C}/contacts`, { date: '2026-11-09', channel: 'line' })).status).toBe(201);
    let c = (await w.staff.get('/api/recalls')).body.find((x: any) => x.patientId === C);
    expect(c).toMatchObject({ attempts: 1, contactOn: '2026-11-23', contactable: true });
    w.clock.set('2026-11-23T09:00:00'); await w.staff.post(`/api/patients/${C}/contacts`, { date: '2026-11-23', channel: 'sms' });
    w.clock.set('2026-12-07T09:00:00'); await w.staff.post(`/api/patients/${C}/contacts`, { date: '2026-12-07', channel: 'phone' });
    c = (await w.staff.get('/api/recalls')).body.find((x: any) => x.patientId === C);
    expect(c).toMatchObject({ attempts: 3, contactable: false, reason: 'max_attempts', contactOn: null });
    expect((await w.staff.post(`/api/patients/${E}/contacts`, { date: '2026-12-07', channel: 'line' })).status).toBe(409);
    expect((await w.staff.post(`/api/patients/${C}/contacts`, { date: '2026-12-08', channel: 'line' })).status).toBe(422); // 未来
    await w.visit(C, '2026-12-07');
    expect((await w.staff.get('/api/recalls')).body.find((x: any) => x.patientId === C)).toBeUndefined();
  });
  it('きょう連絡する人の CSV(整形した電話番号)。連絡拒否と連絡済みは出ない。患者の変更は監査ログに残る', async () => {
    const { w, C } = await seeded();
    const csv = (await w.staff.get('/api/recalls/call-list.csv')).body as string;
    expect(csv).toContain('C:過ぎた,090-0000-1002,2025-12-01,2026-06-01,overdue,0');
    expect(csv).not.toContain('E:連絡拒否');
    await w.staff.post(`/api/patients/${C}/contacts`, { date: '2026-11-09', channel: 'line' });
    expect(((await w.staff.get('/api/recalls/call-list.csv')).body as string)).not.toContain('C:過ぎた');
    const log = w.db.prepare("SELECT new_values FROM audit_log WHERE table_name = 'patients' AND action = 'update'").get() as any;
    expect(JSON.parse(log.new_values).opt_out).toBe(1);
  });
});
