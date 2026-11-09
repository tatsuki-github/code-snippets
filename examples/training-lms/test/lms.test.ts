import { describe, expect, it } from 'vitest';
import { QUESTIONS, RIGHT, world } from './helpers';

describe('講座の登録', () => {
  it('設問の誤り(正解が選択肢に無い・ID 重複・出題数が多すぎる)は 422 で内容を返す。未知の kind も 422', async () => {
    const w = await world();
    const bad = await w.c.admin.post('/api/courses', { title: 't', passPercent: 80, timeLimitMin: 10, maxAttempts: 1, validMonths: 12, pick: 9, questions: [...QUESTIONS, { id: 'helmet', kind: 'single', choices: ['a', 'b'], answer: 'c' }] });
    expect(bad.status).toBe(422);
    expect(bad.body.error.details).toEqual(expect.arrayContaining(['設問 ID が重複しています: helmet', 'helmet: 正解「c」が選択肢にありません', '出題数(9)が設問数(6)を超えています']));
    const kind = await w.c.admin.post('/api/courses', { title: 't', passPercent: 80, timeLimitMin: 10, maxAttempts: 1, validMonths: 12, questions: [{ id: 'x', kind: 'essay', answer: ['a'] }] });
    expect(kind.status).toBe(422);
    expect(kind.body.error.details[0].path).toBe('questions[0].kind');
    expect((await w.c.mgr.post('/api/courses', { title: 't', passPercent: 80, timeLimitMin: 10, maxAttempts: 1, validMonths: 12, questions: QUESTIONS })).status).toBe(403);
  });
});

describe('受験と採点', () => {
  it('問題に正解は含まれず、再読み込みしても同じ並び。受講者ごとに並びが違う', async () => {
    const w = await world();
    const id = await w.course({ pick: 4 });
    const s1 = (await w.c.l1.post(`/api/courses/${id}/attempts`)).body;
    expect(s1.questions).toHaveLength(4);
    expect(JSON.stringify(s1)).not.toContain('answer');
    expect((await w.c.l1.get(`/api/attempts/${s1.attemptId}`)).body.questions).toEqual(s1.questions);
    expect((await w.c.l2.get(`/api/attempts/${s1.attemptId}`)).status).toBe(404); // 他人の受験は見えない
    const s2 = (await w.c.l2.post(`/api/courses/${id}/attempts`)).body;
    expect(s2.questions.map((q: any) => q.id)).not.toEqual(s1.questions.map((q: any) => q.id)); // 種(受験 ID)が違う
  });
  it('合格で修了証(CERT-2026-00001)を発行し、有効期限は 12 か月後。二重提出は 409', async () => {
    const w = await world();
    const id = await w.course();
    const s = (await w.c.l1.post(`/api/courses/${id}/attempts`)).body;
    const r = await w.c.l1.post(`/api/attempts/${s.attemptId}/submit`, { answers: { ...RIGHT, ky: 'ｋｙ活動' } });
    expect(r.body).toMatchObject({ earned: 6, total: 6, passed: true, certificate: { number: 'CERT-2026-00001', expiresOn: '2027-11-09' } });
    expect((await w.c.l1.post(`/api/attempts/${s.attemptId}/submit`, { answers: RIGHT })).status).toBe(409);
    expect((await w.c.l1.post(`/api/courses/${id}/attempts`)).status).toBe(409); // 修了済み
  });
  it('出題外の設問の回答は採点に含めない(抽選で外れた設問)', async () => {
    const w = await world();
    const id = await w.course({ pick: 3, passPercent: 100 });
    const s = (await w.c.l1.post(`/api/courses/${id}/attempts`)).body;
    const picked = Object.fromEntries(s.questions.map((q: any) => [q.id, (RIGHT as any)[q.id]]));
    const r = (await w.c.l1.post(`/api/attempts/${s.attemptId}/submit`, { answers: picked })).body;
    expect(r.total).toBe(s.questions.reduce((n: number, q: any) => n + q.points, 0));
    expect(r.passed).toBe(true);
  });
  it('不合格 → 60 分は再受験できず、3 回で上限。受験中は 2 件目を開始できない', async () => {
    const w = await world();
    const id = await w.course();
    const wrong = { helmet: '帽子' };
    expect((await w.take(w.c.l1, id, wrong)).body.passed).toBe(false);
    const cd = await w.c.l1.post(`/api/courses/${id}/attempts`);
    expect(cd.status).toBe(409);
    expect(cd.body.error.details).toEqual({ reason: 'cooldown', nextAt: '2026-11-09T02:00:00.000Z' });
    w.clock.set('2026-11-09T11:00:00');
    expect((await w.c.l1.post(`/api/courses/${id}/attempts`)).status).toBe(201);
    expect((await w.c.l1.post(`/api/courses/${id}/attempts`)).body.error.details.reason).toBe('in_progress');
    const open = w.db.prepare('SELECT id FROM attempts WHERE submitted_at IS NULL').get() as { id: string };
    await w.c.l1.post(`/api/attempts/${open.id}/submit`, { answers: wrong });
    w.clock.set('2026-11-09T13:00:00');
    expect((await w.take(w.c.l1, id, wrong)).body.passed).toBe(false);
    w.clock.set('2026-11-09T15:00:00');
    expect((await w.c.l1.post(`/api/courses/${id}/attempts`)).body.error.details.reason).toBe('max_attempts');
  });
  it('制限時間(+60 秒の猶予)を過ぎた提出は全問正解でも不合格', async () => {
    const w = await world();
    const id = await w.course();
    const s = (await w.c.l1.post(`/api/courses/${id}/attempts`)).body;
    w.clock.set('2026-11-09T10:31:00');
    expect((await w.c.l1.post(`/api/attempts/${s.attemptId}/submit`, { answers: RIGHT })).body).toMatchObject({ passed: true });
    const s2 = (await w.c.l2.post(`/api/courses/${id}/attempts`)).body;
    w.clock.set('2026-11-09T11:02:00');
    expect((await w.c.l2.get(`/api/attempts/${s2.attemptId}`)).body.submitted).toBe(false);
    w.clock.set('2026-11-09T11:02:01'); // 10:31 開始 + 30 分 + 猶予 60 秒を 1 秒過ぎた
    expect((await w.c.l2.post(`/api/attempts/${s2.attemptId}/submit`, { answers: RIGHT })).body).toMatchObject({ passed: false, late: true, certificate: null });
  });
  it('受験中に講座の設問を差し替えても、開始時の設問で採点する', async () => {
    const w = await world();
    const id = await w.course();
    const s = (await w.c.l1.post(`/api/courses/${id}/attempts`)).body;
    const changed = QUESTIONS.map((q) => (q.id === 'helmet' ? { ...q, answer: '帽子' } : q));
    expect((await w.c.admin.put(`/api/courses/${id}/questions`, { questions: changed })).body.course.version).toBe(2);
    expect((await w.c.l1.post(`/api/attempts/${s.attemptId}/submit`, { answers: RIGHT })).body.earned).toBe(6);
  });
  it('受講期限は実在する日付だけ(2026-02-30 は 422)', async () => {
    const w = await world();
    const id = await w.course();
    expect((await w.c.mgr.post('/api/assignments', { courseId: id, userIds: [w.userId('l1@x.example.com')], dueOn: '2027-02-30' })).status).toBe(422);
  });
  it('割り当てられていない講座は受験できない', async () => {
    const w = await world();
    const r = await w.c.admin.post('/api/courses', { title: '別', passPercent: 80, timeLimitMin: 10, maxAttempts: 1, validMonths: 12, questions: QUESTIONS });
    expect((await w.c.l1.post(`/api/courses/${r.body.course.id}/attempts`)).status).toBe(403);
  });
});

describe('有効期限と更新', () => {
  it('1/31 に修了・1 か月有効 → 2/28 まで。期限 30 日前から「期限間近」、過ぎると「失効」', async () => {
    const w = await world('2027-01-31T09:00:00');
    const r = await w.c.admin.post('/api/courses', { title: '月次点検', passPercent: 80, timeLimitMin: 30, maxAttempts: 3, validMonths: 1, renewWindowDays: 10, questions: QUESTIONS });
    const id = r.body.course.id;
    await w.c.mgr.post('/api/assignments', { courseId: id, userIds: [w.userId('l1@x.example.com')], dueOn: '2027-02-10' });
    expect((await w.take(w.c.l1, id)).body.certificate.expiresOn).toBe('2027-02-28');
    expect((await w.c.l1.get('/api/me/training')).body.training[0]).toMatchObject({ status: 'expiring', overdue: false });
    w.clock.set('2027-03-01T08:59:00'); // 日本時間の日付で判定(UTC では 2/28)
    expect((await w.c.l1.get('/api/me/training')).body.training[0]).toMatchObject({ status: 'expired', overdue: true });
  });
  it('更新の受付期間より前は受験不要。期間内に合格すると、残りの有効期限から延長し、受験回数は数え直す', async () => {
    const w = await world('2026-11-09T10:00:00');
    const id = await w.course({ maxAttempts: 1 });
    expect((await w.take(w.c.l1, id)).body.certificate.expiresOn).toBe('2027-11-09');
    w.clock.set('2027-09-01T10:00:00');
    expect((await w.c.l1.post(`/api/courses/${id}/attempts`)).body.error.message).toContain('2027-09-10 から');
    w.clock.set('2027-09-10T10:00:00');
    const renewed = (await w.take(w.c.l1, id)).body; // maxAttempts=1 でも、前回の受験は数えない
    expect(renewed.certificate).toEqual({ number: 'CERT-2027-00001', expiresOn: '2028-11-09' });
  });
  it('未受講のまま期限を過ぎると overdue。管理者向け CSV(BOM 付き)に状況が出る', async () => {
    const w = await world();
    const id = await w.course();
    await w.take(w.c.l1, id);
    await w.take(w.c.l2, id, { helmet: '帽子' });
    w.clock.set('2026-12-01T10:00:00');
    expect((await w.c.l2.get('/api/me/training')).body.training[0]).toMatchObject({ status: 'failed', overdue: true });
    const csv = await w.c.mgr.get('/api/reports/compliance.csv');
    expect(csv.body).toContain('l1@x.example.com,安全衛生教育,修了,,2026-11-30,CERT-2026-00001,2027-11-09');
    expect(csv.body).toContain('l2@x.example.com,安全衛生教育,不合格,超過,2026-11-30,,');
    expect(new Uint8Array(await csv.raw.clone().arrayBuffer()).slice(0, 3)).toEqual(new Uint8Array([0xef, 0xbb, 0xbf]));
    expect((await w.c.l1.get('/api/reports/compliance.csv')).status).toBe(403);
  });
});
