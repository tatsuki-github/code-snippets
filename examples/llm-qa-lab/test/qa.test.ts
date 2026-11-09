import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('スイートと評価', () => {
  it('出力を検査して問題ごとの合否と、合格率の信頼区間を返す(8/10 は約 0.49〜0.94)', async () => {
    const w = await world();
    const s = await w.suite(10);
    const r = await w.record(s, 'v1', w.outputs(10, (i) => i >= 2));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ cases: 10, passed: 8, passRate: 0.8 });
    expect(r.body.interval.lower).toBeCloseTo(0.4902, 3);
    expect(r.body.results.find((c: any) => c.caseId === 'q0')).toMatchObject({ passed: false, failedChecks: ['contains:OK', 'notContains:NG'] });
  });
  it('出力が無い問題は黙って除かず、不合格(missing)に数える。ゲートも不合格', async () => {
    const w = await world();
    const s = await w.suite(5);
    const r = await w.record(s, 'v1', w.outputs(4, () => true)); // q4 の出力が無い
    expect(r.body).toMatchObject({ cases: 5, passed: 4, missing: ['q4'] });
    const g = (await w.op.get(`/api/runs/${r.body.runId}/gate`)).body;
    expect(g.pass).toBe(false);
    expect(g.reasons[0]).toContain('出力が無い問題');
  });
  it('複数回の出力: 過半数が合格で合格。不安定な問題(flaky)を挙げ、pass@k を返す', async () => {
    const w = await world();
    const s = await w.suite(2);
    const r = await w.record(s, 'v1', [{ caseId: 'q0', outputs: ['OK', 'OK', 'NG', 'OK', 'OK'] }, { caseId: 'q1', outputs: ['NG', 'NG', 'NG', 'OK'] }]);
    expect(r.body.flaky).toEqual(['q0', 'q1']);
    const [q0, q1] = r.body.results;
    expect(q0).toMatchObject({ samples: 5, passes: 4, passed: true, kind: 'flaky', passAt: 1 });
    expect(q1).toMatchObject({ samples: 4, passes: 1, passed: false });
    expect(q1.passAt).toBeCloseTo(1, 12); // 4 回中 1 回正解 → 4 回試せば必ず 1 回は当たる
  });
  it('検査の種類: JSON のキー・正規表現・長さ・個人情報。不正な正規表現は 422', async () => {
    const w = await world();
    const s = (await w.op.post('/api/suites', { name: 'kinds', cases: [{ id: 'c1', prompt: 'p', checks: [{ type: 'jsonKeys', keys: ['answer', 'sources'] }, { type: 'maxLength', value: 60 }, { type: 'noPii' }, { type: 'regex', pattern: '^\\{' }] }] })).body.id;
    const ok = await w.record(s, 'ok', [{ caseId: 'c1', outputs: ['{"answer":"はい","sources":[]}'] }]);
    expect(ok.body.passed).toBe(1);
    const bad = await w.record(s, 'bad', [{ caseId: 'c1', outputs: ['{"answer":"連絡は a@example.com へ","sources":[],"x":"' + 'あ'.repeat(60) + '"}'] }]);
    expect(bad.body.results[0].failedChecks).toEqual(['maxLength:60', 'noPii']);
    expect((await w.record(s, 'notjson', [{ caseId: 'c1', outputs: ['はい'] }])).body.results[0].failedChecks).toContain('jsonKeys:invalid-json');
    expect((await w.op.post('/api/suites', { name: 'bad', cases: [{ id: 'c', prompt: 'p', checks: [{ type: 'regex', pattern: '(' }] }] })).status).toBe(422);
    expect((await w.op.post('/api/suites', { name: 'long', cases: [{ id: 'c', prompt: 'p', checks: [{ type: 'regex', pattern: 'a'.repeat(201) }] }] })).status).toBe(422);
  });
  it('入力の誤り: 重複する問題・スイートにない問題は 422', async () => {
    const w = await world();
    const s = await w.suite(2);
    expect((await w.record(s, 'x', [{ caseId: 'q0', outputs: ['OK'] }, { caseId: 'q0', outputs: ['OK'] }])).status).toBe(422);
    expect((await w.record(s, 'x', [{ caseId: 'zz', outputs: ['OK'] }])).status).toBe(422);
    expect((await w.op.post('/api/suites', { name: 'dup', cases: [{ id: 'a', prompt: 'p', checks: [{ type: 'noPii' }] }, { id: 'a', prompt: 'p', checks: [{ type: 'noPii' }] }] })).status).toBe(422);
  });
});

describe('ゲート(基準との比較)', () => {
  it('基準は管理者だけが指定。悪化が有意でなければ合格、有意な悪化(10 問悪化・2 問改善)は不合格', async () => {
    const w = await world();
    const s = await w.suite(42);
    const base = await w.record(s, 'base', w.outputs(42, (i) => i < 40)); // q0..q39 合格、q40・q41 不合格
    expect((await w.op.post(`/api/runs/${base.body.runId}/baseline`)).status).toBe(403);
    expect((await w.admin.post(`/api/runs/${base.body.runId}/baseline`)).status).toBe(200);
    const small = await w.record(s, 'cand-small', w.outputs(42, (i) => i >= 5 && i < 40)); // 5 問悪化・0 改善
    const g1 = (await w.op.get(`/api/runs/${small.body.runId}/gate`)).body;
    expect(g1.comparison).toMatchObject({ regressed: 5, improved: 0 });
    expect(g1.comparison.pValue).toBeCloseTo(0.0625, 10); // 5 対 0 は p = 2 × (1/32)。有意でないので悪化とは判定しない
    expect(g1.pass).toBe(true);
    const big = await w.record(s, 'cand-big', w.outputs(42, (i) => (i >= 10 && i < 40) || i >= 40)); // 10 問悪化・2 問改善
    const g2 = (await w.op.get(`/api/runs/${big.body.runId}/gate`)).body;
    expect(g2.comparison).toMatchObject({ regressed: 10, improved: 2, verdict: 'regression' });
    expect(g2.pass).toBe(false);
    expect(g2.reasons[0]).toContain('有意に悪化');
  });
  it('合格率の信頼区間の下限がスイートの基準(minLower)未満なら不合格。基準を変えると別の基準に置き換わる', async () => {
    const w = await world();
    const s = await w.suite(10, { minLower: 0.6 });
    const r = await w.record(s, 'v1', w.outputs(10, (i) => i >= 2)); // 8/10: 下限 0.49 < 0.6
    const g = (await w.op.get(`/api/runs/${r.body.runId}/gate`)).body;
    expect(g.pass).toBe(false);
    expect(g.reasons[0]).toContain('下限');
    const all = await w.record(s, 'v2', w.outputs(10, () => true)); // 10/10: 下限 0.72
    expect((await w.op.get(`/api/runs/${all.body.runId}/gate`)).body.pass).toBe(true);
    await w.admin.post(`/api/runs/${r.body.runId}/baseline`);
    await w.admin.post(`/api/runs/${all.body.runId}/baseline`);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM runs WHERE is_baseline = 1').get() as any).n).toBe(1);
    expect((await w.op.get('/api/runs/not-an-id/gate')).status).toBe(404);
    expect((await w.op.get(`/api/runs/${all.body.runId}/report.csv`)).body).toContain('q0,1,1,1,stable_pass');
  });
});
