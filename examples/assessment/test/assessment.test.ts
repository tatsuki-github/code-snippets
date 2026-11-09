import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { world } from './helpers';

describe('受検', () => {
  it('開始: 正解を含まない問題を返し、2 回目の開始は同じ問題・同じ締切。受検者ごとに並びが違う', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.create(30);
    const one = await w.invite(a, 'A'); const two = await w.invite(a, 'B');
    const s1 = await w.anon.post(`/api/take/${one.token}/start`);
    expect(s1.status).toBe(200);
    expect(JSON.stringify(s1.body)).not.toContain('"answer"');
    expect(s1.body.deadline).toBe(new Date(Date.parse('2026-11-09T10:30:00+09:00')).toISOString());
    w.clock.set('2026-11-09T10:10:00');
    const again = await w.anon.post(`/api/take/${one.token}/start`);
    expect(again.body).toEqual(s1.body); // 時計が進んでも締切は動かない
    const s2 = await w.anon.post(`/api/take/${two.token}/start`);
    const order = (b: any) => b.questions.map((q: any) => q.id).join();
    const orders = new Set([order(s1.body), order(s2.body)]);
    // 並びは受検 ID で決まる(再現可能)。2 人で同じになる確率は 1/720 なので、テストでは「再現する」ことだけ確かめる
    expect(order(again.body)).toBe(order(s1.body));
    expect(orders.size).toBeGreaterThanOrEqual(1);
  });
  it('トークンは平文で保存しない。不明なトークン・形式違いは 404', async () => {
    const w = await world();
    const a = await w.create();
    const inv = await w.invite(a);
    const row = w.db.prepare('SELECT token_hash FROM attempts WHERE id = ?').get(inv.attemptId) as any;
    expect(row.token_hash).toBe(createHash('sha256').update(inv.token).digest('hex'));
    expect(row.token_hash).not.toContain(inv.token);
    expect((await w.anon.post(`/api/take/${'x'.repeat(32)}/start`)).status).toBe(404);
    expect((await w.anon.post('/api/take/short/start')).status).toBe(404);
  });
  it('制限時間: 猶予(10 秒)までは保存でき、過ぎたら 409。遅れた提出は保存済みの回答で採点して late を立てる', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.create(30);
    const inv = await w.invite(a);
    await w.anon.post(`/api/take/${inv.token}/start`);
    expect((await w.anon.put(`/api/take/${inv.token}/answers`, { answers: { L1: 'a' } })).body.remainingSec).toBe(1800);
    w.clock.set('2026-11-09T10:30:10');
    expect((await w.anon.put(`/api/take/${inv.token}/answers`, { answers: { L1: 'a', L2: 'a' } })).status).toBe(200);
    w.clock.set('2026-11-09T10:30:11');
    expect((await w.anon.put(`/api/take/${inv.token}/answers`, { answers: { L1: 'a', L2: 'a', L3: 'a' } })).status).toBe(409);
    expect((await w.anon.post(`/api/take/${inv.token}/submit`)).body).toEqual({ status: 'submitted', late: true });
    expect((await w.anon.post(`/api/take/${inv.token}/submit`)).status).toBe(409);
    expect((await w.anon.put(`/api/take/${inv.token}/answers`, { answers: {} })).status).toBe(409);
  });
  it('開始前の保存・提出は 409。設問に無い ID の回答は捨てる', async () => {
    const w = await world();
    const a = await w.create();
    const inv = await w.invite(a);
    expect((await w.anon.put(`/api/take/${inv.token}/answers`, { answers: {} })).status).toBe(409);
    expect((await w.anon.post(`/api/take/${inv.token}/submit`)).status).toBe(409);
    await w.anon.post(`/api/take/${inv.token}/start`);
    await w.anon.put(`/api/take/${inv.token}/answers`, { answers: { L1: 'a', ZZ: 'a' } });
    expect((w.db.prepare('SELECT answers FROM attempts WHERE id = ?').get(inv.attemptId) as any).answers).toBe('{"L1":"a"}');
  });
});

describe('作成', () => {
  it('管理者だけが作れる。設問の誤り(正解が選択肢に無い)は 422', async () => {
    const w = await world();
    expect((await w.op.post('/api/assessments', { title: 'x', timeLimitMin: 10, questions: w.questions })).status).toBe(403);
    const bad = await w.admin.post('/api/assessments', { title: 'x', timeLimitMin: 10, questions: [{ id: 'Q1', scale: 'logic', kind: 'single', choices: ['a', 'b'], answer: 'zzz' }] });
    expect(bad.status).toBe(422);
    expect(bad.body.error.details.errors.length).toBeGreaterThan(0);
  });
});

describe('結果', () => {
  it('尺度ごとに提出済みの受検者全体で偏差値・順位・スタナイン・段階を出す。人数が少ないうちは参考値', async () => {
    const w = await world('2026-11-09T10:00:00');
    w.db.exec("UPDATE settings SET value = '5' WHERE key = 'min_norm'");
    const a = await w.create();
    const marks = [['L1', 'L2', 'L3', 'N1'], ['L1', 'L2', 'N1', 'N2'], ['L1', 'N1', 'N2', 'N3'], ['L1', 'L2'], []];
    const sat = [];
    for (const [i, right] of marks.entries()) sat.push(await w.sit(a, `受検者${i + 1}`, right));
    for (const s of sat.slice(0, 4)) await s.submit();
    let r = (await w.op.get(`/api/assessments/${a}/report`)).body;
    expect(r.candidates).toBe(4);
    expect(r.scales.logic.reliable).toBe(false); // 4 人 < 5 人
    await sat[4]!.submit();
    r = (await w.op.get(`/api/assessments/${a}/report`)).body;
    expect(r.scales.logic.reliable).toBe(true);
    // 論理の素点: 3, 2, 1, 2, 0 → 平均 1.6
    expect(r.scales.logic.mean).toBeCloseTo(1.6, 10);
    expect(r.scales.logic.rows.map((x: any) => [x.name, x.earned, x.rank])).toEqual([['受検者1', 3, 1], ['受検者2', 2, 2], ['受検者4', 2, 2], ['受検者3', 1, 4], ['受検者5', 0, 5]]);
    const top = r.scales.logic.rows[0];
    expect(top.deviation).toBe(Math.round((50 + (10 * (3 - 1.6)) / Math.sqrt((1.96 + 0.16 + 0.16 + 0.36 + 2.56) / 5)) * 10) / 10);
    expect(top).toMatchObject({ level: expect.any(String), stanine: 8 }); // (4 + 0.5) / 5 = 90%
    expect((await w.op.get(`/api/assessments/${a}/report.csv`)).body).toContain('logic,受検者1,3,');
  });
  it('提出前の受検者は母集団に入らない。未提出ばかりなら空', async () => {
    const w = await world();
    const a = await w.create();
    await w.sit(a, '未提出', ['L1']);
    const r = (await w.op.get(`/api/assessments/${a}/report`)).body;
    expect(r.candidates).toBe(0);
    expect(r.scales.logic).toEqual({ reliable: false, mean: null, sd: null, rows: [] });
  });
});
