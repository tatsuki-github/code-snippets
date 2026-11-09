import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('登録と個人情報', () => {
  it('在留カード番号は暗号化して保存し、表示は末尾だけ。全体の表示は管理者だけ。同じ番号(表記ゆれ含む)は 409', async () => {
    const w = await world();
    const r = await w.worker();
    expect(r.status).toBe(201);
    const raw = w.db.prepare('SELECT card_enc FROM workers WHERE id = ?').get(r.body.id) as any;
    expect(raw.card_enc).not.toContain('AB12345678CD');
    expect(raw.card_enc.startsWith('v1.k1.')).toBe(true);
    expect((await w.op.get(`/api/workers/${r.body.id}`)).body.card).toMatch(/^\*+8CD$|\*8CD$/);
    expect((await w.op.get(`/api/workers/${r.body.id}?reveal=1`)).status).toBe(403);
    expect((await w.admin.get(`/api/workers/${r.body.id}?reveal=1`)).body.card).toBe('AB12345678CD');
    expect((await w.worker({ cardNo: 'ab-1234 5678-cd' })).status).toBe(409);
    expect((await w.worker({ validUntil: '2026-03-31' })).status).toBe(422);
  });
});

describe('更新の申請と特例期間', () => {
  it('申請できるのは満了日の 3 か月前(2026-12-31)から満了日まで。申請中は特例期間として就労できる', async () => {
    const w = await world('2026-12-30T10:00:00');
    const { body } = await w.worker();
    expect(body.id).toBe(1);
    expect((await w.op.post('/api/workers/1/applications', { appliedOn: '2026-12-30' })).status).toBe(422); // 早すぎる
    w.clock.set('2027-03-31T10:00:00');
    expect((await w.op.post('/api/workers/1/applications', { appliedOn: '2027-03-31' })).status).toBe(201);
    expect((await w.op.post('/api/workers/1/applications', { appliedOn: '2027-03-31' })).status).toBe(409);
    w.clock.set('2027-05-31T10:00:00');
    expect((await w.op.get('/api/workers/1/eligibility')).body).toEqual({ on: '2027-05-31', ok: true, reason: 'special_period' });
    w.clock.set('2027-06-01T10:00:00');
    expect((await w.op.get('/api/workers/1/eligibility')).body).toMatchObject({ ok: false, reason: 'expired' });
  });
  it('申請しないまま期限を過ぎるとシフトを入れられない(409)。期限の日までは入れられる', async () => {
    const w = await world('2027-03-01T10:00:00');
    await w.worker();
    expect((await w.op.post('/api/workers/1/shifts', { date: '2027-03-31' })).body).toEqual({ date: '2027-03-31', reason: 'valid' });
    const bad = await w.op.post('/api/workers/1/shifts', { date: '2027-04-01' });
    expect(bad.status).toBe(409);
    expect(bad.body.error.details).toEqual({ reason: 'expired', validUntil: '2027-03-31' });
  });
  it('許可されると新しい在留期間に切り替わり、終わった期間が履歴に入る。不許可なら処分の日から就労不可', async () => {
    const w = await world('2027-02-01T10:00:00');
    await w.worker(); await w.worker({ name: 'チャン', cardNo: 'ZZ99999999YY' });
    await w.op.post('/api/workers/1/applications', { appliedOn: '2027-02-01' });
    await w.op.post('/api/workers/2/applications', { appliedOn: '2027-02-01' });
    w.clock.set('2027-04-15T10:00:00');
    const ok = await w.op.post('/api/workers/1/decision', { decidedOn: '2027-04-10', approved: true, newValidUntil: '2028-03-31' });
    expect(ok.body).toMatchObject({ periodStart: '2027-04-01', validUntil: '2028-03-31', application: null });
    expect((await w.op.post('/api/workers/1/decision', { decidedOn: '2027-04-10', approved: true, newValidUntil: '2029-03-31' })).status).toBe(409);
    expect((await w.op.post('/api/workers/2/decision', { decidedOn: '2027-04-10', approved: true })).status).toBe(422);
    await w.op.post('/api/workers/2/decision', { decidedOn: '2027-04-10', approved: false });
    expect((await w.op.get('/api/workers/2/eligibility?on=2027-04-09')).body.ok).toBe(true);
    expect((await w.op.get('/api/workers/2/eligibility?on=2027-04-10')).body).toMatchObject({ ok: false, reason: 'decided' });
  });
});

describe('通算の上限とアラート', () => {
  it('特定技能 1 号は通算 60 か月までの残りを返す(過去の期間 + 現在の期間のきょうまで)', async () => {
    const w = await world('2026-10-01T10:00:00');
    const r = await w.worker({ periodStart: '2026-04-01', validUntil: '2027-03-31', pastPeriods: [{ from: '2022-04-01', to: '2024-03-31' }, { from: '2024-04-01', to: '2026-03-31' }] });
    const cap = (await w.op.get(`/api/workers/${r.body.id}`)).body.cap;
    expect(cap).toMatchObject({ usedMonths: 54, usedDays: 1, remainingMonths: 5, remainingDays: 29, exceeded: false }); // 48 か月 + 現在の 4/1〜10/1(両端を含めて 6 か月と 1 日)= 54 か月と 1 日。残りは 5 か月 29 日
  });
  it('期限切れ・申請の時期・間もなく申請の時期を、期限の近い順に。CSV', async () => {
    const w = await world('2027-01-10T10:00:00');
    await w.worker({ name: 'A 期限切れ', periodStart: '2025-04-01', validUntil: '2026-12-31', cardNo: 'A000000001' });
    await w.worker({ name: 'B 申請の時期', cardNo: 'B000000002' });
    await w.worker({ name: 'C まだ先', periodStart: '2026-11-01', validUntil: '2028-10-31', cardNo: 'C000000003' });
    expect((await w.op.get('/api/alerts')).body.map((x: any) => [x.name, x.kind])).toEqual([['A 期限切れ', 'expired'], ['B 申請の時期', 'apply_now']]);
    expect((await w.op.get('/api/alerts.csv')).body).toContain('B 申請の時期,apply_now,2027-03-31,80');
    expect((await w.op.get('/api/workers/999')).status).toBe(404);
  });
});
