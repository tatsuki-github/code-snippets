import { beforeEach, describe, expect, it } from 'vitest';
import { expectApiError, type TestClient } from '../src/lib/apiTestKit';
import { loanExistence } from '../src/rules/loanExistence';
import { clock, newCase, PROCEDURES, rawCase, seedReference, setup, type World } from './helpers';
import type { RawCase } from '../src/normalize';
import type { RulePackage } from '../src/kernel/kernel';

let w: World;
let admin: TestClient, s1: TestClient, s2: TestClient, rvQ: TestClient, rvN: TestClient, auth: TestClient, qc: TestClient;
beforeEach(async () => {
  w = await setup();
  admin = await seedReference(w);
  [s1, s2, rvQ, rvN, auth, qc] = await Promise.all(['s1@t1.test', 's2@t1.test', 'rv-q@t1.test', 'rv-n@t1.test', 'auth@t1.test', 'qc@t1.test'].map(w.login));
});
const mkCase = async (id: string, over: Record<string, unknown> = {}, raw?: RawCase) => { const r = await s1.post('/api/cases', newCase(id, over, raw)); expect(r.status, JSON.stringify(r.body)).toBe(201); return r.body; };
const runCase = async (id: string, c: TestClient = s1) => { const r = await c.post(`/api/cases/${id}/runs`); expect(r.status, JSON.stringify(r.body)).toBe(201); return r.body as { runId: number; overall: string; resultHash: string; channels: Record<string, string[]> }; };
const withoutConfirmation = (): RawCase => { const r = rawCase(); r.lenders![1]!.evidences = [r.lenders![1]!.evidences![1]!]; return r; };

describe('正常系: 取込 → 実行 → 提出', () => {
  it('表記ゆれのある取込データが正規化され、合格 → 提出できる。履歴は検証に通る', async () => {
    const created = await mkCase('C1');
    expect(created.inputVersion).toBe(1);
    const r = await runCase('C1');
    expect(r.overall).toBe('Passed');
    expect(r.channels).toEqual({ requiredErrors: [], warnings: [], humanChecks: [], pendingInputs: [] });
    const g = await s1.get(`/api/runs/${r.runId}/gate`);
    expect(g.body).toMatchObject({ decision: 'Allow', mode: 'Hard', latest: true });
    const sub = await s1.post(`/api/runs/${r.runId}/submit`);
    expect(sub.status).toBe(201);
    expect(sub.body.decision).toBe('Allow');
    const v = await qc.get('/api/audit/verify');
    expect(v.body).toMatchObject({ ok: true });
    expect(v.body.count).toBeGreaterThanOrEqual(6);
    const ev = await qc.get('/api/audit/events');
    expect(ev.body.items.map((e: { type: string }) => e.type)).toEqual(expect.arrayContaining(['reference.registered', 'package.registered', 'case.created', 'run.executed', 'submission.accepted']));
  });

  it('実行結果に ルール版・入力版・カーネル版・ハッシュが残り、根拠まで辿れる', async () => {
    await mkCase('C2', {}, withoutConfirmation());
    const r = await runCase('C2');
    const got = await s1.get(`/api/runs/${r.runId}?ruleId=BL-001`);
    expect(got.body.run).toMatchObject({ package: 'loan-existence-completeness@1.0.0', kernelVersion: '0.1.0', inputVersion: 1 }); // 取込時の入力と同じ内容なので新しい版は作らない
    expect(got.body.run.resultHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    const f = got.body.findings.find((x: { scopeId: string }) => x.scopeId === 'L2');
    expect(f).toMatchObject({ outcome: 'Fail', reasonCode: 'no_confirmation' });
    expect(f.reads).toContain('item.evidences');
    expect(f.remediation).toMatch(/残高確認書/);
    const csv = await s1.get(`/api/runs/${r.runId}/report?format=csv`);
    expect(csv.status).toBe(200);
    expect(csv.body).toContain('BL-001');
    expect([...new Uint8Array(await csv.raw.clone().arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // Excel 用の BOM
  });

  it('取込データの誤りは行単位で 422（金額・日付・未知の種類）。dryRun は保存しない', async () => {
    const bad = rawCase();
    bad.lenders![0]!.balance = '1億円'; bad.lenders![0]!.contractFrom = '2025/2/30'; bad.lenders![1]!.kind = '謎の借入';
    const r = await s1.post('/api/cases', newCase('BAD', {}, bad));
    expectApiError(r, 422, 'import_invalid');
    expect(r.body.error.details.map((i: { path: string }) => i.path)).toEqual(expect.arrayContaining(['lenders[0].balance', 'lenders[0].contractFrom', 'lenders[1].kind']));
    expect((await s1.get('/api/cases/BAD')).status).toBe(404); // 失敗した作成は残らない
    await mkCase('C3');
    const dry = await s1.put('/api/cases/C3/input?dryRun=1', { raw: rawCase() });
    expect(dry.body).toMatchObject({ dryRun: true });
    const real = await s1.put('/api/cases/C3/input', { raw: rawCase() });
    expect(real.body).toMatchObject({ dryRun: false, reused: true, inputVersion: 1 }); // 同じ内容は新しい版を作らない
  });

  it('未確定（TBD）・曖昧な借入先は「保留」になり、提出は阻止される', async () => {
    const raw = rawCase();
    raw.lenders![0]!.balance = '調整中';
    raw.lenders!.push({ id: 'L3', name: 'ABC商事', balance: 0, kind: '借入金', repaid: 'はい', relatedParty: 'いいえ', contractFrom: '2026-04-01', contractTo: '2031-03-31', evidences: [{ refId: 'EV-5', kind: '確認書', balanceDate: '2030-03-31', balance: 0, hash: 'sha256:ee' }, { refId: 'EV-6', kind: '契約書', hash: 'sha256:ff' }] });
    await mkCase('C4', {}, raw);
    const r = await runCase('C4');
    expect(r.overall).toBe('Hold');
    expect(r.channels.pendingInputs).toEqual(expect.arrayContaining(['BL-003@L1', 'BL-004@L3', 'BL-006@case']));
    expectApiError(await s1.post(`/api/runs/${r.runId}/submit`), 409, 'gate_blocked');
  });
});

describe('ゲートと権限者例外（FR-09 / FR-10）', () => {
  const failing = async (id: string, over: Record<string, unknown> = {}) => { await mkCase(id, over, withoutConfirmation()); return runCase(id); };

  it('Hard: 不合格は阻止。権限者の例外承認で提出できるが、結果は書き換わらない', async () => {
    const r = await failing('H1');
    expect(r.overall).toBe('Failed');
    expectApiError(await s1.post(`/api/runs/${r.runId}/submit`), 409, 'gate_blocked');
    const ex = await auth.post(`/api/runs/${r.runId}/exceptions`, { reason: '確認書は到着済み。原本の取込待ち', expiresAt: '2030-04-17T00:00:00Z' });
    expect(ex.status, JSON.stringify(ex.body)).toBe(201);
    const sub = await s1.post(`/api/runs/${r.runId}/submit`);
    expect(sub.body.decision).toBe('ExceptionApproved');
    const after = await s1.get(`/api/runs/${r.runId}`);
    expect(after.body.run.overall).toBe('Failed');
    expect(after.body.run.resultHash).toBe(r.resultHash);
    expect(after.body.channels.requiredErrors.length).toBeGreaterThan(0);
  });

  it('例外は 権限者のみ／実行者本人は不可／理由必須／期限は未来で最長30日', async () => {
    const r = await failing('H2');
    const body = { reason: '承認済みの理由です', expiresAt: '2030-04-17T00:00:00Z' };
    expectApiError(await s1.post(`/api/runs/${r.runId}/exceptions`, body), 403, 'forbidden');
    expectApiError(await rvQ.post(`/api/runs/${r.runId}/exceptions`, body), 403, 'forbidden');
    expectApiError(await auth.post(`/api/runs/${r.runId}/exceptions`, { ...body, reason: '短い' }), 422);
    expectApiError(await auth.post(`/api/runs/${r.runId}/exceptions`, { ...body, expiresAt: '2030-04-10T02:00:00Z' }), 422, 'invalid_expiry');
    expectApiError(await auth.post(`/api/runs/${r.runId}/exceptions`, { ...body, expiresAt: '2030-06-01T00:00:00Z' }), 422, 'expiry_too_long');
    expectApiError(await auth.post(`/api/runs/${r.runId}/exceptions`, { ...body, expiresAt: 'not-a-date' }), 422, 'invalid_expiry');
    // 権限者が自分で実行した結果に自己承認はできない（権限者に実行権限を与えていないため、ここでは権限者以外の実行者を使う別経路で確認）
  });

  it('有効期限が過ぎると例外は無効になり、再び阻止される', async () => {
    const r = await failing('H3');
    await auth.post(`/api/runs/${r.runId}/exceptions`, { reason: '期限つきの例外承認', expiresAt: '2030-04-11T00:00:00Z' });
    expect((await s1.get(`/api/runs/${r.runId}/gate`)).body.decision).toBe('ExceptionApproved');
    clock.now = new Date('2030-04-11T00:00:01Z');
    s1 = await w.login('s1@t1.test'); // アクセストークンは15分で切れるので入り直す
    expect((await s1.get(`/api/runs/${r.runId}/gate`)).body).toMatchObject({ decision: 'Block', exceptionActive: false });
  });

  it('取り消した例外は無効。例外は特定の結果ハッシュに紐づき、入力が変わった新しい実行には引き継がれない', async () => {
    const r = await failing('H4');
    const ex = await auth.post(`/api/runs/${r.runId}/exceptions`, { reason: '一時的な例外承認です', expiresAt: '2030-04-12T00:00:00Z' });
    expect((await auth.delete(`/api/exceptions/${ex.body.exceptionId}`)).status).toBe(200);
    expect((await s1.get(`/api/runs/${r.runId}/gate`)).body.decision).toBe('Block');
    expectApiError(await auth.delete(`/api/exceptions/${ex.body.exceptionId}`), 409, 'already_revoked');
    const ex2 = await auth.post(`/api/runs/${r.runId}/exceptions`, { reason: '再度の例外承認です', expiresAt: '2030-04-12T00:00:00Z' });
    expect(ex2.status).toBe(201);
    // 入力を少し変えて（別の不備）再実行 → 結果ハッシュが変わるので、前の実行の例外は新しい実行に効かない
    const changed = withoutConfirmation(); changed.glTotal = '160,000,000';
    await s1.put('/api/cases/H4/input', { raw: changed });
    const r2 = await runCase('H4');
    expect(r2.resultHash).not.toBe(r.resultHash);
    expect((await s1.get(`/api/runs/${r2.runId}/gate`)).body).toMatchObject({ decision: 'Block', exceptionActive: false });
    expectApiError(await s1.post(`/api/runs/${r.runId}/submit`), 409, 'stale_run'); // 古い実行では提出できない
  });

  it('Soft: 合格でなければ確認記録つきで許可。確認なしは 409。Hard 専用の例外は Soft には作れない', async () => {
    const r = await failing('S1', { gateMode: 'Soft' });
    expect((await s1.get(`/api/runs/${r.runId}/gate`)).body.decision).toBe('AllowWithConfirmation');
    expectApiError(await s1.post(`/api/runs/${r.runId}/submit`), 409, 'confirmation_required');
    expectApiError(await auth.post(`/api/runs/${r.runId}/exceptions`, { reason: 'Soft には不要なはず', expiresAt: '2030-04-12T00:00:00Z' }), 409, 'exception_not_applicable');
    const ok = await s1.post(`/api/runs/${r.runId}/submit`, { confirm: true });
    expect(ok.body.decision).toBe('AllowWithConfirmation');
    const ev = (await qc.get('/api/audit/events?limit=500')).body.items;
    expect(ev.find((e: { type: string }) => e.type === 'submission.accepted').payload).toMatchObject({ decision: 'AllowWithConfirmation', overall: 'Failed' });
  });

  it('合格の実行に例外は不要（409）', async () => {
    await mkCase('P1');
    const r = await runCase('P1');
    expectApiError(await auth.post(`/api/runs/${r.runId}/exceptions`, { reason: '不要な例外承認です', expiresAt: '2030-04-12T00:00:00Z' }), 409, 'exception_not_needed');
  });
});

describe('レビュー（FR-14）', () => {
  const highValue = (): RawCase => { const r = rawCase(); r.lenders![0]!.balance = '200,000,000'; r.lenders![0]!.evidences![0]!.balance = '200,000,000'; r.glTotal = '250,000,000'; return r; };
  it('高額の借入先はレビュー完了まで保留。回答者本人・非有資格者の承認は完了にならない。期限超過も保留', async () => {
    await mkCase('R1', {}, highValue());
    let r = await runCase('R1');
    expect(r.overall).toBe('Hold');
    expect(r.channels.humanChecks).toContain('BL-008@L1');
    expect((await s1.post('/api/cases/R1/reviews', { id: 'T1', itemId: 'L1', dueDate: '2030-04-20', question: '借入条件の妥当性を確認' })).status).toBe(201);
    expectApiError(await rvQ.post('/api/cases/R1/reviews/T1/approve'), 409, 'review_not_answered');
    expect((await s1.post('/api/cases/R1/reviews/T1/answer', { answer: '契約書を確認。問題なし' })).status).toBe(200);
    expectApiError(await s1.post('/api/cases/R1/reviews/T1/approve'), 403, 'forbidden'); // 職員にはレビュー承認の権限がない
    // 非有資格者の承認 → 承認はされるが「有資格」ではないので完了とみなさない
    expect((await rvN.post('/api/cases/R1/reviews/T1/approve')).body).toMatchObject({ status: 'approved', qualified: false });
    r = await runCase('R1');
    expect(r.overall).toBe('Hold');
    expect((await s1.get(`/api/runs/${r.runId}?ruleId=BL-008`)).body.findings[0].reasonCode).toBe('review_not_approved');
    // 承認済みは変更できない（やり直しは新しいレビュータスクで）
    expectApiError(await s2.post('/api/cases/R1/reviews/T1/answer', { answer: '書き換え' }), 409, 'review_final');
    // 新しいタスクを有資格者が承認 → 合格
    await s1.post('/api/cases/R1/reviews', { id: 'T2', itemId: 'L1', dueDate: '2030-04-20', question: '再レビュー' });
    await s2.post('/api/cases/R1/reviews/T2/answer', { answer: '再確認済み' });
    expect((await rvQ.post('/api/cases/R1/reviews/T2/approve')).body.qualified).toBe(true);
    r = await runCase('R1');
    expect(r.overall).toBe('Passed'); // T1（非有資格の承認）が残っていても、有資格者が承認した T2 があれば充足
  });

  it('期限超過は日付で確定する（基準日は実行日 JST）。承認済みは超過にならない', async () => {
    await mkCase('R2', {}, highValue());
    await s1.post('/api/cases/R2/reviews', { id: 'T1', itemId: 'L1', dueDate: '2030-04-12', question: 'レビュー依頼' });
    await s1.post('/api/cases/R2/reviews/T1/answer', { answer: '確認済み' });
    let r = await runCase('R2');
    expect((await s1.get(`/api/runs/${r.runId}?ruleId=BL-008`)).body.findings[0].reasonCode).toBe('review_not_approved');
    clock.now = new Date('2030-04-13T00:00:00Z'); // JST 4/13 09:00 → 期限(4/12)超過
    [s1, rvQ] = await Promise.all([w.login('s1@t1.test'), w.login('rv-q@t1.test')]);
    r = await runCase('R2');
    expect((await s1.get(`/api/runs/${r.runId}?ruleId=BL-008`)).body.findings[0].reasonCode).toBe('review_overdue');
    await rvQ.post('/api/cases/R2/reviews/T1/approve');
    r = await runCase('R2');
    expect(r.overall).toBe('Passed');
    expect((await s1.get(`/api/runs/${r.runId}?ruleId=BL-008`)).body.findings[0].outcome).toBe('Pass');
  });

  it('実行後にレビュー状況が変わると、古い実行では提出できない（stale_input）', async () => {
    await mkCase('R3', {}, highValue());
    await s1.post('/api/cases/R3/reviews', { id: 'T1', itemId: 'L1', dueDate: '2030-04-20', question: 'レビュー依頼' });
    await s1.post('/api/cases/R3/reviews/T1/answer', { answer: '確認' });
    await rvQ.post('/api/cases/R3/reviews/T1/approve');
    const r = await runCase('R3');
    expect(r.overall).toBe('Passed');
    await s1.post('/api/cases/R3/reviews', { id: 'T2', itemId: 'L1', dueDate: '2030-04-20', question: '追加のレビュー' }); // 新しい未完了タスクが増えた
    expectApiError(await s1.post(`/api/runs/${r.runId}/submit`), 409, 'stale_input');
  });
});

describe('多重防御（アプリの検査を迂回された場合に DB が止める）', () => {
  it('回答者本人の承認は、サービス層の検査でも DB の CHECK 制約でも拒否される', async () => {
    await mkCase('M1', {}, (() => { const r = rawCase(); r.lenders![0]!.balance = '200,000,000'; return r; })());
    await s1.post('/api/cases/M1/reviews', { id: 'T1', itemId: 'L1', dueDate: '2030-04-20', question: 'レビュー依頼' });
    await s1.post('/api/cases/M1/reviews/T1/answer', { answer: '確認' });
    const me = w.svc.getCase({ userId: 2, email: 's1', role: 'staff', tenantId: 't1', qualified: true }, 'M1');
    expect(me.id).toBe('M1');
    const answerer = (w.db.prepare("SELECT answered_by FROM review_tasks WHERE id = 'T1'").get() as { answered_by: number }).answered_by;
    // サービスを直接呼ぶ（権限チェックを通らない経路）
    expect(() => w.svc.approveReview({ userId: answerer, email: 'x', role: 'reviewer', tenantId: 't1', qualified: true }, 'M1', 'T1')).toThrow(/回答者本人/);
    expect(() => w.db.prepare("UPDATE review_tasks SET status = 'approved', approved_by = answered_by, approved_at = 'x', approver_qualified = 1 WHERE id = 'T1'").run()).toThrow(/CHECK/);
  });
  it('実行した本人は、権限者の資格があっても自分の実行結果の例外を承認できない（サービス層）', async () => {
    await mkCase('M3', {}, withoutConfirmation()); const r = await runCase('M3');
    const creator = (w.db.prepare('SELECT created_by FROM runs WHERE id = ?').get(r.runId) as { created_by: number }).created_by;
    expect(() => w.svc.createException({ userId: creator, email: 'x', role: 'authority', tenantId: 't1', qualified: true }, r.runId, { reason: '自己承認を試みる', expiresAt: '2030-04-12T00:00:00Z' })).toThrow(/実行した本人/);
  });
  it('本文を書き換えてハッシュも計算し直しても、署名鍵が無ければ署名が合わず実行を中止する', async () => {
    await mkCase('M4');
    const { hashOf } = await import('../src/lib/canonicalJson');
    w.db.exec('DROP TRIGGER rule_packages_no_update');
    const row = w.db.prepare('SELECT body_json FROM rule_packages').get() as { body_json: string };
    const forged = JSON.parse(row.body_json); forged.params.toleranceYen = 999_999_999;
    w.db.prepare('UPDATE rule_packages SET body_json = ?, hash = ?').run(JSON.stringify(forged), hashOf(forged));
    expectApiError(await s1.post('/api/cases/M4/runs'), 500, 'package_tampered');
  });
  it('結果ハッシュが書き換えられた実行には、例外承認は効かない', async () => {
    await mkCase('M2', {}, withoutConfirmation()); const r = await runCase('M2');
    await auth.post(`/api/runs/${r.runId}/exceptions`, { reason: '例外承認の理由です', expiresAt: '2030-04-12T00:00:00Z' });
    expect((await s1.get(`/api/runs/${r.runId}/gate`)).body.decision).toBe('ExceptionApproved');
    w.db.exec('DROP TRIGGER runs_immutable');
    w.db.prepare("UPDATE runs SET result_hash = 'sha256:forged' WHERE id = ?").run(r.runId);
    expect((await s1.get(`/api/runs/${r.runId}/gate`)).body).toMatchObject({ decision: 'Block', exceptionActive: false });
  });
});

describe('凍結・再実行（FR-15 / AC-03）', () => {
  it('凍結すると再実行でき、同じ結果ハッシュで完全一致する。未凍結は再実行不可', async () => {
    await mkCase('F1', {}, withoutConfirmation());
    const r = await runCase('F1');
    expectApiError(await qc.post(`/api/runs/${r.runId}/rerun`), 409, 'not_frozen');
    const fz = await qc.post(`/api/runs/${r.runId}/freeze`);
    expect(fz.status).toBe(201);
    expectApiError(await qc.post(`/api/runs/${r.runId}/freeze`), 409, 'already_frozen');
    const again = await qc.post(`/api/runs/${r.runId}/rerun`);
    expect(again.body).toMatchObject({ identical: true, diffCount: 0, rerunHash: r.resultHash });
    // 入力が変わっても、凍結した実行の再実行は凍結時点の入力を使う
    await s1.put('/api/cases/F1/input', { raw: rawCase() });
    expect((await qc.post(`/api/runs/${r.runId}/rerun`)).body).toMatchObject({ identical: true, previousOverall: 'Failed' });
  });

  it('新しいルール版で再実行すると、差分（再検証の影響）が分かる', async () => {
    await mkCase('F2');
    const r = await runCase('F2');
    await s1.post(`/api/runs/${r.runId}/freeze`);
    const v11: RulePackage = JSON.parse(JSON.stringify(loanExistence));
    v11.version = '1.1.0'; v11.effectiveFrom = '2030-05-01'; v11.params = { ...v11.params, toleranceYen: 0 };
    v11.rules.find((x) => x.id === 'BL-005')!.severity = 'required'; // 助言 → 必須（意味の変更）
    v11.rules.find((x) => x.id === 'BL-005')!.decide[0]!.when = { op: 'lt', args: [{ ref: 'item.contract.validTo' }, { lit: '2035-04-01' }] };
    expect((await admin.post('/api/packages', v11)).status).toBe(201);
    const res = await qc.post(`/api/runs/${r.runId}/rerun`, { packageVersion: '1.1.0' });
    expect(res.body.identical).toBe(false);
    expect(res.body.overall).toBe('Failed');
    expect(res.body.previousOverall).toBe('Passed');
    expect(res.body.diffs.length).toBeGreaterThan(0);
    expect(res.body.diffs.some((d: { path: string }) => d.path.includes('/overall'))).toBe(true);
    // 元の実行は変わらない
    expect((await s1.get(`/api/runs/${r.runId}`)).body.run.overall).toBe('Passed');
  });

  it('適用開始日で版が切り替わる: 期末日が適用開始日より前なら旧版を使う', async () => {
    const v11: RulePackage = JSON.parse(JSON.stringify(loanExistence));
    v11.version = '1.1.0'; v11.effectiveFrom = '2030-05-01';
    v11.rules.find((x) => x.id === 'BL-005')!.severity = 'required';
    await admin.post('/api/packages', v11);
    await mkCase('F3'); // 期末日 2030-03-31 < 2030-05-01
    expect((await runCase('F3')).overall).toBe('Passed');
    expect((await s1.get(`/api/runs/${(await s1.get('/api/cases/F3')).body.latestRunId}`)).body.run.package).toBe('loan-existence-completeness@1.0.0');
    const later = rawCase(); later.periodStart = '2030-04-01'; later.periodEnd = '2031-03-31';
    for (const l of later.lenders!) for (const e of l.evidences!) if (e.balanceDate) e.balanceDate = '2031-03-31';
    await mkCase('F4', {}, later);
    expect((await s1.get(`/api/runs/${(await runCase('F4')).runId}`)).body.run.package).toBe('loan-existence-completeness@1.1.0');
  });
});

describe('ルールパッケージ管理（FR-11 / FR-21）', () => {
  const clone = (): RulePackage => JSON.parse(JSON.stringify(loanExistence));
  it('登録済みの版は上書きできない。意味の変更は patch 不可・適用開始日が後であること。表示だけの変更は patch でよい', async () => {
    expectApiError(await admin.post('/api/packages', loanExistence), 409, 'version_exists');
    const sem = clone(); sem.version = '1.0.1'; sem.effectiveFrom = '2030-06-01'; sem.rules[0]!.severity = 'advisory';
    expectApiError(await admin.post('/api/packages', sem), 422, 'incompatible_version');
    const sem2 = clone(); sem2.version = '1.1.0'; sem2.rules[0]!.severity = 'advisory';
    expectApiError(await admin.post('/api/packages', sem2), 422, 'incompatible_version'); // 適用開始日が同じ
    const cosm = clone(); cosm.version = '1.0.1'; cosm.rules[0]!.remediation = '文言だけ変更';
    const ok = await admin.post('/api/packages', cosm);
    expect(ok.status).toBe(201);
    expect(ok.body.diff.changeClass).toBe('cosmetic');
    const old = clone(); old.version = '0.9.0';
    expectApiError(await admin.post('/api/packages', old), 422, 'incompatible_version');
  });
  it('壊れたルール（未知の演算・未束縛の変数・スコープ違反・形式不正）は登録時に拒否', async () => {
    const bad = clone(); bad.id = 'bad'; bad.version = '1.0.0';
    bad.rules[0]!.decide[0]!.when = { op: 'frobnicate', args: [] } as never;
    bad.rules[1]!.decide[0]!.when = { op: 'eq', args: [{ ref: '$zzz.x' }, { lit: 1 }] };
    bad.rules[5]!.decide[0]!.when = { op: 'eq', args: [{ ref: 'item.bookBalance' }, { lit: 1 }] }; // case スコープで item は不可
    const r = await admin.post('/api/packages', bad);
    expectApiError(r, 422, 'package_invalid');
    const msgs = r.body.error.details.map((d: { message: string }) => d.message).join('\n');
    expect(msgs).toMatch(/未知の演算/); expect(msgs).toMatch(/未束縛/); expect(msgs).toMatch(/スコープ/);
    expectApiError(await admin.post('/api/packages', { id: 'x' }), 422, 'package_invalid');
    expectApiError(await admin.post('/api/packages', { ...clone(), rules: [{ id: 'BL-001' }] }), 422, 'package_invalid');
  });
  it('DB 上でパッケージが書き換えられていたら（署名不一致）実行を中止する', async () => {
    await mkCase('T1');
    w.db.exec('DROP TRIGGER rule_packages_no_update');
    w.db.prepare("UPDATE rule_packages SET body_json = replace(body_json, '\"toleranceYen\":0', '\"toleranceYen\":999999999')").run();
    expectApiError(await s1.post('/api/cases/T1/runs'), 500, 'package_tampered');
  });
  it('登録できるのは管理者だけ', async () => {
    expectApiError(await s1.post('/api/packages', loanExistence), 403, 'forbidden');
    expectApiError(await auth.post('/api/reference-tables/lender_master', { version: 'x', body: {} }), 403, 'forbidden');
  });
});

describe('テナント分離（NFR-04 / AC-11）', () => {
  it('他テナントの案件・実行・履歴・パッケージは見えない／触れない', async () => {
    await mkCase('X1');
    const r = await runCase('X1');
    const s1b = await w.login('s1@t2.test');
    const admin2 = await w.login('admin@t2.test');
    expect((await s1b.get('/api/cases/X1')).status).toBe(404);
    expect((await s1b.get(`/api/runs/${r.runId}`)).status).toBe(404);
    expect((await s1b.get(`/api/runs/${r.runId}/gate`)).status).toBe(404);
    expect((await s1b.get(`/api/runs/${r.runId}/report`)).status).toBe(404);
    expect((await s1b.post(`/api/runs/${r.runId}/freeze`)).status).toBe(404);
    expect((await s1b.post(`/api/runs/${r.runId}/submit`)).status).toBe(404);
    expect((await s1b.post('/api/cases/X1/runs')).status).toBe(404);
    expect((await s1b.post('/api/cases/X1/reviews', { id: 'T', itemId: 'L1', dueDate: '2030-04-20', question: 'レビュー依頼' })).status).toBe(404);
    expect((await admin2.get('/api/packages')).body.items).toEqual([]);
    // 他テナントの参照表・パッケージを案件に使えない
    expectApiError(await s1b.post('/api/cases', newCase('X2')), 422, 'package_missing');
    // 同じ案件IDでも別テナントなら別物
    await admin2.post('/api/reference-tables/lender_master', { version: 'master-2030-03', body: { version: 'master-2030-03', entries: [] } });
    await admin2.post('/api/reference-tables/procedure_sets', { version: 'procedures-2030', body: PROCEDURES });
    await admin2.post('/api/packages', loanExistence);
    expect((await s1b.post('/api/cases', newCase('X1'))).status).toBe(201);
    // 履歴はテナントごとに独立したチェーン
    const e1 = (await qc.get('/api/audit/events?limit=500')).body.items;
    expect(e1.every((e: { subject: string }) => !e.subject.includes('t2'))).toBe(true);
    expect((await qc.get('/api/audit/verify')).body.ok).toBe(true);
  });
  it('DB の複合外部キーが、別テナントの行を指す挿入を拒否する', async () => {
    await mkCase('X3');
    expect(() => w.db.prepare("INSERT INTO review_tasks (tenant_id, case_id, id, item_id, due_date, question, created_by, created_at) VALUES ('t2', 'X3', 'T', 'L1', '2030-01-01', 'q', 1, 'now')").run()).toThrow(/FOREIGN KEY/);
  });
  it('権限: 参照のみのロールは書き込めず、職員は管理操作・承認操作ができない', async () => {
    expectApiError(await qc.post('/api/cases', newCase('Q1')), 403, 'forbidden');
    expectApiError(await rvQ.post('/api/cases/X/runs'), 403, 'forbidden');
    expectApiError(await s1.get('/api/audit/events'), 403, 'forbidden');
    expectApiError(await s1.post('/api/cases/X/reviews/T/approve'), 403, 'forbidden');
    expect((await w.login('s1@t1.test').then((c) => c.get('/api/cases/NONE'))).status).toBe(404);
  });
});

describe('追記型ログの改ざん検知（NFR-07）', () => {
  it('通常の UPDATE/DELETE はトリガーが拒否する。トリガーを外して書き換えると検証が失敗する', async () => {
    await mkCase('L1'); await runCase('L1');
    expect(() => w.db.prepare("UPDATE event_log SET actor = 'x' WHERE seq = 1").run()).toThrow(/append-only/);
    expect(() => w.db.prepare('DELETE FROM event_log WHERE seq = 1').run()).toThrow(/append-only/);
    const anchor = (await qc.get('/api/audit/anchor')).body.anchor as { seq: number; hash: string };
    expect(anchor.seq).toBeGreaterThanOrEqual(5);
    w.db.exec('DROP TRIGGER event_log_no_update');
    w.db.prepare("UPDATE event_log SET payload = replace(payload, 'Passed', 'Failed') WHERE type = 'run.executed'").run();
    const v = (await qc.get('/api/audit/verify')).body;
    expect(v).toMatchObject({ ok: false, reason: 'hash_mismatch' });
    expect(v.brokenAt).toBeGreaterThan(0);
  });
  it('行を消すと連番の飛びで検出。末尾を切り詰めるとアンカーで検出', async () => {
    await mkCase('L2'); await runCase('L2');
    const anchor = (await qc.get('/api/audit/anchor')).body.anchor as { seq: number; hash: string };
    await mkCase('L3');
    w.db.exec('DROP TRIGGER event_log_no_delete');
    w.db.prepare('DELETE FROM event_log WHERE seq > ?').run(anchor.seq - 1); // 末尾を削る（連番は途切れない）
    expect((await qc.get('/api/audit/verify')).body.ok).toBe(true); // アンカー無しでは見抜けない
    expect((await qc.get(`/api/audit/verify?anchorSeq=${anchor.seq}&anchorHash=${anchor.hash}`)).body).toMatchObject({ ok: false, reason: 'anchor_missing' });
  });
  it('全行を整合するよう作り直されても、外部保管のアンカーと合わなければ検出できる', async () => {
    await mkCase('L4'); await runCase('L4');
    const anchor = (await qc.get('/api/audit/anchor')).body.anchor as { seq: number; hash: string };
    // 攻撃者: トリガーを外し、payload を書き換え、以降のハッシュを計算し直す
    const { sha256Hex, canonicalize } = await import('../src/lib/canonicalJson');
    w.db.exec('DROP TRIGGER event_log_no_update; DROP TRIGGER event_log_chain_check;');
    const rows = w.db.prepare("SELECT * FROM event_log WHERE tenant_id = 't1' ORDER BY seq").all() as Array<Record<string, string | number>>;
    let prev = 'sha256:genesis';
    for (const r of rows) {
      const payload = r.type === 'run.executed' ? String(r.payload).replace('Passed', 'Failed') : String(r.payload);
      const hash = `sha256:${sha256Hex(canonicalize({ v: 1, tenant: 't1', seq: r.seq, prev, at: r.at, actor: r.actor, type: r.type, subject: r.subject, payload }))}`;
      w.db.prepare('UPDATE event_log SET payload = ?, prev_hash = ?, hash = ? WHERE tenant_id = ? AND seq = ?').run(payload, prev, hash, 't1', r.seq);
      prev = hash;
    }
    expect((await qc.get('/api/audit/verify')).body.ok).toBe(true); // 整合しているので内部検証は通る
    expect((await qc.get(`/api/audit/verify?anchorSeq=${anchor.seq}&anchorHash=${anchor.hash}`)).body).toMatchObject({ ok: false, reason: 'anchor_mismatch' });
  });
  it('自己整合しているがつながっていない行（prev_hash が前の行のハッシュと違う）を差し込まれても検出する', async () => {
    await mkCase('L7'); await runCase('L7');
    const { sha256Hex, canonicalize } = await import('../src/lib/canonicalJson');
    w.db.exec('DROP TRIGGER event_log_no_update');
    const row = w.db.prepare("SELECT * FROM event_log WHERE tenant_id = 't1' AND seq = 3").get() as Record<string, string | number>;
    const forgedPrev = 'sha256:' + '0'.repeat(64);
    const hash = `sha256:${sha256Hex(canonicalize({ v: 1, tenant: 't1', seq: 3, prev: forgedPrev, at: row.at, actor: row.actor, type: row.type, subject: row.subject, payload: row.payload }))}`;
    w.db.prepare("UPDATE event_log SET prev_hash = ?, hash = ? WHERE tenant_id = 't1' AND seq = 3").run(forgedPrev, hash);
    expect((await qc.get('/api/audit/verify')).body).toMatchObject({ ok: false, reason: 'prev_mismatch', brokenAt: 3 });
  });
  it('DB のトリガーは seq の飛び・つながりの不整合な挿入も拒否する', async () => {
    await mkCase('L5');
    expect(() => w.db.prepare("INSERT INTO event_log (tenant_id, seq, at, actor, type, subject, payload, prev_hash, hash) VALUES ('t1', 999, 'x', 'a', 't', 's', '{}', 'sha256:genesis', 'h')").run()).toThrow(/chain broken/);
  });
  it('実行・凍結・再実行・承認の追記は、操作者と時刻・バージョン情報を含む', async () => {
    await mkCase('L6'); const r = await runCase('L6'); await qc.post(`/api/runs/${r.runId}/freeze`); await qc.post(`/api/runs/${r.runId}/rerun`);
    const ev = (await qc.get('/api/audit/events?limit=500')).body.items as Array<{ type: string; actor: string; at: string; payload: Record<string, unknown> }>;
    const exec = ev.find((e) => e.type === 'run.executed')!;
    expect(exec.actor).toMatch(/^user:\d+$/);
    expect(exec.at).toBe('2030-04-10T03:00:00.000Z');
    expect(exec.payload).toMatchObject({ kernel: '0.1.0', package: 'loan-existence-completeness@1.0.0' });
    expect(ev.map((e) => e.type)).toEqual(expect.arrayContaining(['run.frozen', 'run.rerun']));
  });
});

describe('DB の不変性（runs / スナップショット / 入力）', () => {
  it('実行結果・入力・スナップショットは更新も削除もできない（凍結の記録だけ 1 回）', async () => {
    await mkCase('D1'); const r = await runCase('D1');
    expect(() => w.db.prepare("UPDATE runs SET overall = 'Failed' WHERE id = ?").run(r.runId)).toThrow(/immutable/);
    expect(() => w.db.prepare('DELETE FROM runs WHERE id = ?').run(r.runId)).toThrow(/append-only/);
    expect(() => w.db.prepare("UPDATE case_inputs SET input_json = '{}'").run()).toThrow(/append-only/);
    await qc.post(`/api/runs/${r.runId}/freeze`);
    expect(() => w.db.prepare("UPDATE runs SET frozen_at = 'x' WHERE id = ?").run(r.runId)).toThrow(/immutable/);
    expect(() => w.db.prepare("UPDATE snapshots SET bundle_json = '{}'").run()).toThrow(/append-only/);
  });
  it('スナップショットが DB で書き換えられたら、再実行は拒否する', async () => {
    await mkCase('D2'); const r = await runCase('D2'); await qc.post(`/api/runs/${r.runId}/freeze`);
    w.db.exec('DROP TRIGGER snapshots_no_update');
    w.db.prepare("UPDATE snapshots SET bundle_json = replace(bundle_json, 'Passed', 'Failed')").run();
    expectApiError(await qc.post(`/api/runs/${r.runId}/rerun`), 500, 'snapshot_tampered');
  });
});
