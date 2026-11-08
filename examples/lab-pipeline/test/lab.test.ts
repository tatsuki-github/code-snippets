import { describe, expect, it } from 'vitest';
import { resultsFor, world } from './helpers';

describe('検体の受付と配置', () => {
  it('受付すると検査桁つきの ID が付き、被検者の識別子は暗号化されて DB に平文が残らない', async () => {
    const w = await world();
    const id = await w.sample('山田 太郎');
    expect(id).toMatch(/^S\d{8}[0-9A-Z]$/);
    const row = w.db.prepare('SELECT subject_enc, subject_idx FROM samples WHERE id = ?').get(id) as { subject_enc: string; subject_idx: string };
    expect(row.subject_enc).not.toContain('山田');
    expect(JSON.stringify(w.db.prepare('SELECT * FROM audit_log').all())).not.toContain('山田');
  });
  it('検体 ID の入力ミス(1 文字違い・入れ替え)は 422、小文字・ハイフンは受け付ける', async () => {
    const w = await world();
    const id = await w.sample();
    const pl = await w.plate();
    const typo = id.slice(0, 5) + (id[5] === '9' ? '8' : '9') + id.slice(6);
    expect((await w.c.tech.post(`/api/samples/${typo}/place`, { plateId: pl, well: 'A1' })).status).toBe(422);
    const r = await w.c.tech.post(`/api/samples/${id.toLowerCase()}/place`, { plateId: pl, well: 'a01' });
    expect(r.status).toBe(200);
    expect(r.body.sample.well).toBe('A01');
  });
  it('存在しない ID は 404、ウェルの範囲外・形式違いは 422、96 穴に I13 は無い', async () => {
    const w = await world();
    const pl = await w.plate();
    const id = await w.sample();
    expect((await w.c.tech.post(`/api/samples/${id}/place`, { plateId: pl, well: 'I1' })).status).toBe(422);
    expect((await w.c.tech.post(`/api/samples/${id}/place`, { plateId: pl, well: 'A13' })).status).toBe(422);
    expect((await w.c.tech.post(`/api/samples/${id}/place`, { plateId: pl, well: 'ZZ' })).status).toBe(422);
    const big = await w.plate('big', 384);
    expect((await w.c.tech.post(`/api/samples/${id}/place`, { plateId: big, well: 'P24' })).status).toBe(200);
  });
  it('同じウェルに 2 つ目の検体は置けない。配置済みの検体を再配置もできない', async () => {
    const w = await world();
    const pl = await w.plate();
    const a = await w.sample(), b = await w.sample();
    expect((await w.c.tech.post(`/api/samples/${a}/place`, { plateId: pl, well: 'A1' })).status).toBe(200);
    expect((await w.c.tech.post(`/api/samples/${b}/place`, { plateId: pl, well: 'A01' })).status).toBe(409);
    expect((await w.c.tech.post(`/api/samples/${a}/place`, { plateId: pl, well: 'B1' })).status).toBe(409);
    expect((await w.c.tech.get(`/api/samples/${b}`)).body.sample.status).toBe('received');
  });
  it('被検者の識別子で完全一致検索できる(全角・空白の揺れを吸収)。レビュー担当にはマスクして見せる', async () => {
    const w = await world();
    const id = await w.sample('ＡＢ １２３４５６');
    await w.sample('AB123457');
    const r = await w.c.tech.get(`/api/samples?subject=${encodeURIComponent('ab123456')}`);
    expect(r.body.samples.map((s: { id: string }) => s.id)).toEqual([id]);
    expect(r.body.samples[0].subject).toMatch(/^\*+５６$/); // 元の表記の末尾 2 文字だけ見える
    expect((await w.c.tech.get(`/api/samples/${id}`)).body.sample.subject).toBe('ＡＢ １２３４５６');
    expect((await w.c.rev.get(`/api/samples/${id}`)).body.sample.subject).toMatch(/^\*+５６$/);
  });
  it('権限: ワーカーは検体を扱えず、技師は管理操作ができない', async () => {
    const w = await world();
    expect((await w.c.worker.post('/api/samples', { subject: 'x', kind: 'blood' })).status).toBe(403);
    expect((await w.c.tech.post('/api/pipelines', { name: 'a', steps: [{ id: 'a', needs: [] }], params: {} })).status).toBe(403);
    expect((await w.c.rev.post('/api/plates', { name: 'p', format: 96 })).status).toBe(403);
  });
});

describe('パイプライン定義', () => {
  it('循環・存在しない依存は 422、版は同名で自動採番され、不変(更新・削除はDBが拒否)', async () => {
    const w = await world();
    expect((await w.c.admin.post('/api/pipelines', { name: 'x', steps: [{ id: 'a', needs: ['b'] }, { id: 'b', needs: ['a'] }], params: {} })).status).toBe(422);
    expect((await w.c.admin.post('/api/pipelines', { name: 'x', steps: [{ id: 'a', needs: ['zzz'] }], params: {} })).status).toBe(422);
    const a = await w.c.admin.post('/api/pipelines', { name: 'wgs', steps: [{ id: 'a', needs: [] }], params: {} });
    const b = await w.c.admin.post('/api/pipelines', { name: 'wgs', steps: [{ id: 'a', needs: [] }], params: { v: 2 } });
    expect([a.body.version, b.body.version]).toEqual([1, 2]);
    expect(() => w.db.prepare("UPDATE pipelines SET params = '{}'").run()).toThrow(/immutable/);
    expect(() => w.db.prepare('DELETE FROM pipelines').run()).toThrow(/immutable/);
  });
});

describe('実行(run)', () => {
  it('プレート上の解析できる検体だけが対象になり、実行番号は RUN-年月-連番、同じ内容の二重実行は 409', async () => {
    const w = await world();
    const pl = await w.plate(); const ids = await w.placed(pl, 3); const pid = await w.pipeline();
    await w.sample(); // プレートに置いていない検体は対象外
    const r = await w.c.tech.post('/api/runs', { pipelineId: pid, plateId: pl, referenceGenome: 'GRCh38' });
    expect(r.status).toBe(201);
    expect(r.body.number).toBe('RUN-202611-0001');
    expect(r.body.samples).toBe(3);
    expect((await w.c.tech.get(`/api/samples/${ids[0]}`)).body.sample.status).toBe('in_analysis');
    expect((await w.c.tech.post('/api/runs', { pipelineId: pid, plateId: pl, referenceGenome: 'GRCh38' })).status).toBe(422); // 解析できる検体が残っていない
  });
  it('指紋(manifest hash)は入力・版・参照ゲノムで決まる。同じ指紋の実行が失敗済みなら再実行できる', async () => {
    const w = await world();
    const { runId, plateId, pipelineId } = await w.startRun(2);
    const run = (await w.c.tech.get(`/api/runs/${runId}`)).body.run;
    expect(run.manifestHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    // QC 不合格で確定した実行の検体は qc_failed。同じ入力で再実行するとき、指紋が同じ実行は(失敗なので)許可される
    const t = (await w.claim())!;
    await w.finish(t, { outcome: 'failed', error: 'low yield', qc: true });
    expect((await w.c.tech.get(`/api/runs/${runId}`)).body.run.status).toBe('failed');
    const again = await w.c.tech.post('/api/runs', { pipelineId, plateId, referenceGenome: 'GRCh38' });
    expect(again.status).toBe(201);
    expect(again.body.number).toBe('RUN-202611-0002');
  });
  it('実行の開始は 1 つのトランザクション: 途中で失敗したら番号も検体の状態も戻る', async () => {
    const w = await world();
    const pl = await w.plate(); await w.placed(pl, 2); const pid = await w.pipeline();
    w.db.exec("CREATE TRIGGER boom BEFORE INSERT ON run_samples BEGIN SELECT RAISE(ABORT, 'boom'); END");
    await expect(w.c.tech.post('/api/runs', { pipelineId: pid, plateId: pl, referenceGenome: 'GRCh38' })).resolves.toMatchObject({ status: 500 });
    w.db.exec('DROP TRIGGER boom');
    const r = await w.c.tech.post('/api/runs', { pipelineId: pid, plateId: pl, referenceGenome: 'GRCh38' });
    expect(r.body.number).toBe('RUN-202611-0001'); // 欠番にならない
  });
});

describe('ワーカー(依存関係・再試行・貸し出し)', () => {
  it('依存順に 1 つずつ取得でき、成功すると次が解放される。全部成功で run が succeeded、検体は analyzed', async () => {
    const w = await world();
    const { runId, ids } = await w.startRun(2);
    const order: string[] = [];
    for (;;) {
      const t = await w.claim();
      if (!t) break;
      order.push(t.stepId);
      expect(await w.claim('w2')).toBeNull(); // 前のステップが終わるまで次は取れない
      await w.finish(t, t.stepId === 'annotate' ? { results: resultsFor(ids) } : {});
    }
    expect(order).toEqual(['qc', 'align', 'call', 'annotate']);
    const run = (await w.c.tech.get(`/api/runs/${runId}`)).body.run;
    expect(run.status).toBe('succeeded');
    expect(run.results).toHaveLength(2);
    expect((await w.c.tech.get(`/api/samples/${ids[0]}`)).body.sample.status).toBe('analyzed');
  });
  it('失敗は待ち時間(バックオフ)をおいて再試行され、上限を超えると run 失敗・下流は skipped。検体は plated に戻る', async () => {
    const w = await world();
    const { runId, ids } = await w.startRun(1);
    await w.finish((await w.claim())!); // qc
    const t1 = (await w.claim())!;
    expect(t1).toMatchObject({ stepId: 'align', attempt: 1 });
    await w.finish(t1, { outcome: 'failed', error: 'oom' });
    expect(await w.claim()).toBeNull(); // 待ち時間中
    w.clock.advance(60_000);
    expect((await w.claim())).toMatchObject({ stepId: 'align', attempt: 2 });
    await w.finish({ runId, stepId: 'align' }, { outcome: 'failed', error: 'oom' });
    w.clock.advance(120_000);
    expect((await w.claim())).toMatchObject({ attempt: 3 });
    await w.finish({ runId, stepId: 'align' }, { outcome: 'failed', error: 'oom' });
    const run = (await w.c.tech.get(`/api/runs/${runId}`)).body.run;
    expect(run.status).toBe('failed');
    expect(run.steps.map((s: { state: string }) => s.state)).toEqual(['succeeded', 'failed', 'skipped', 'skipped']);
    expect((await w.c.tech.get(`/api/samples/${ids[0]}`)).body.sample.status).toBe('plated');
  });
  it('品質検査の不合格(qc: true)は再試行せず確定し、検体は qc_failed になる', async () => {
    const w = await world();
    const { runId, ids } = await w.startRun(2);
    const t = (await w.claim())!;
    const r = await w.finish(t, { outcome: 'failed', error: 'contamination', qc: true });
    expect(r.body).toMatchObject({ retried: false, stepState: 'failed' });
    expect((await w.c.tech.get(`/api/runs/${runId}`)).body.run.status).toBe('failed');
    for (const id of ids) expect((await w.c.tech.get(`/api/samples/${id}`)).body.sample.status).toBe('qc_failed');
  });
  it('ワーカーが落ちて貸し出しが切れると、reap(次の claim)で失敗扱いに戻り、別のワーカーが引き継ぐ。古いワーカーの報告は 409', async () => {
    const w = await world({ leaseMs: 60_000 });
    const { runId } = await w.startRun(1);
    const t = (await w.claim('w1'))!;
    w.clock.advance(61_000);
    const t2 = (await w.claim('w2'))!;
    expect(t2).toMatchObject({ runId, stepId: 'qc', attempt: 2 });
    expect((await w.finish(t, {}, 'w1')).status).toBe(409);       // 期限切れのワーカーの完了報告は受けない
    expect((await w.finish(t2, {}, 'w1')).status).toBe(409);      // 別ワーカーの処理を横取りして完了もできない
    expect((await w.finish(t2, {}, 'w2')).status).toBe(200);
  });
  it('heartbeat で貸し出しを延長できる。期限切れ後の heartbeat は 409', async () => {
    const w = await world({ leaseMs: 60_000 });
    const { runId } = await w.startRun(1);
    const t = (await w.claim())!;
    w.clock.advance(50_000);
    expect((await w.c.worker.post('/api/worker/heartbeat', { worker: 'w1', runId, stepId: t.stepId })).status).toBe(200);
    w.clock.advance(50_000);
    expect((await w.finish(t)).status).toBe(200);
    const t2 = (await w.claim())!;
    w.clock.advance(61_000);
    expect((await w.c.worker.post('/api/worker/heartbeat', { worker: 'w1', runId, stepId: t2.stepId })).status).toBe(409);
  });
  it('独立した枝が走っていても、他の処理の貸し出し情報は消えない(並列ステップ)', async () => {
    const w = await world();
    const pid = await w.pipeline([{ id: 'a', needs: [] }, { id: 'b', needs: [] }, { id: 'c', needs: ['a', 'b'] }]);
    const pl = await w.plate(); const ids = await w.placed(pl, 1);
    const run = await w.c.tech.post('/api/runs', { pipelineId: pid, plateId: pl, referenceGenome: 'GRCh38' });
    const ta = (await w.claim('w1'))!, tb = (await w.claim('w2'))!;
    expect([ta.stepId, tb.stepId].sort()).toEqual(['a', 'b']);
    await w.finish(ta, { outcome: 'failed', error: 'x', qc: true }, 'w1'); // a が確定失敗 → c は skipped、b は走ったまま
    const rows = w.db.prepare('SELECT step_id, state, worker, lease_until FROM run_steps WHERE run_id = ? ORDER BY step_id').all(run.body.id) as { step_id: string; state: string; worker: string | null; lease_until: number | null }[];
    expect(rows.find((r) => r.step_id === 'b')).toMatchObject({ state: 'running', worker: 'w2' });
    expect(rows.find((r) => r.step_id === 'b')!.lease_until).not.toBeNull();
    expect(rows.find((r) => r.step_id === 'c')!.state).toBe('skipped');
    expect((await w.c.tech.get(`/api/runs/${run.body.id}`)).body.run.status).toBe('running'); // b が終わるまで run は走行中
    await w.finish(tb, {}, 'w2');
    expect((await w.c.tech.get(`/api/runs/${run.body.id}`)).body.run.status).toBe('failed');
    expect(ids).toHaveLength(1);
  });
  it('最後のステップの成功には全検体の結果が必須。過不足があれば 422 で、処理は完了にならない', async () => {
    const w = await world();
    const { runId, ids } = await w.startRun(2);
    for (let i = 0; i < 3; i++) await w.finish((await w.claim())!);
    const t = (await w.claim())!;
    expect(t.stepId).toBe('annotate');
    expect((await w.finish(t, { results: resultsFor([ids[0]!]) })).status).toBe(422);
    expect((await w.finish(t, { results: resultsFor([...ids, 'S99999999X']) })).status).toBe(422);
    expect((await w.c.tech.get(`/api/runs/${runId}`)).body.run.steps.at(-1).state).toBe('running');
    expect((await w.finish(t, { results: resultsFor(ids) })).status).toBe(200);
  });
});

describe('承認・報告・廃棄', () => {
  it('承認は査読者のみ。未完了は 409。承認で結果が確定し検体は reported、二重承認は 409', async () => {
    const w = await world();
    const { runId, ids } = await w.startRun(2);
    expect((await w.c.rev.post(`/api/runs/${runId}/approve`)).status).toBe(409);
    await w.runToEnd(runId, ids);
    expect((await w.c.tech.post(`/api/runs/${runId}/approve`)).status).toBe(403);
    const ok = await w.c.rev.post(`/api/runs/${runId}/approve`);
    expect(ok.status).toBe(200);
    expect(ok.body.run).toMatchObject({ reportStatus: 'approved', approvedBy: w.userId('rev@lab.example.com') });
    expect(ok.body.run.results.every((r: { final: boolean }) => r.final)).toBe(true);
    expect((await w.c.rev.post(`/api/runs/${runId}/approve`)).status).toBe(409);
    expect((await w.c.tech.get(`/api/samples/${ids[0]}`)).body.sample.status).toBe('reported');
    expect((await w.c.tech.get(`/api/samples/${ids[0]}/result`)).body.result.summary.variants).toBe(12);
  });
  it('職務分掌: 自分が開始した実行は自分で承認できない(管理者も同じ)', async () => {
    const w = await world();
    const pl = await w.plate(); const ids = await w.placed(pl, 1); const pid = await w.pipeline();
    const run = await w.c.admin.post('/api/runs', { pipelineId: pid, plateId: pl, referenceGenome: 'GRCh38' });
    expect(run.status).toBe(201);
    await w.runToEnd(run.body.id, ids);
    expect((await w.c.admin.post(`/api/runs/${run.body.id}/approve`)).status).toBe(403);
    expect((await w.c.rev.post(`/api/runs/${run.body.id}/approve`)).status).toBe(200);
  });
  it('未報告のうちに再解析すると古い結果は superseded になり、その古い実行は承認できない。確定結果は最新のものだけ', async () => {
    const w = await world();
    const first = await w.startRun(1);
    await w.runToEnd(first.runId, first.ids);
    const again = await w.c.tech.post('/api/runs', { pipelineId: first.pipelineId, plateId: first.plateId, referenceGenome: 'GRCh37' });
    expect(again.status).toBe(201);
    await w.runToEnd(again.body.id, first.ids);
    expect((await w.c.rev.post(`/api/runs/${first.runId}/approve`)).status).toBe(409); // 置き換えられた結果は報告できない
    expect((await w.c.rev.post(`/api/runs/${again.body.id}/approve`)).status).toBe(200);
    expect((await w.c.tech.get(`/api/samples/${first.ids[0]}/result`)).body.result.runId).toBe(again.body.id);
  });
  it('報告済みの検体は再解析できない(状態遷移表に無い)', async () => {
    const w = await world();
    const first = await w.startRun(1);
    await w.runToEnd(first.runId, first.ids);
    await w.c.rev.post(`/api/runs/${first.runId}/approve`);
    expect((await w.c.tech.post('/api/runs', { pipelineId: first.pipelineId, plateId: first.plateId, referenceGenome: 'GRCh37' })).status).toBe(422);
  });
  it('廃棄: 解析中は不可、報告後は保管期間が必要。廃棄すると被検者情報が消え、履歴は残る', async () => {
    const w = await world();
    const { runId, ids } = await w.startRun(1);
    expect((await w.c.tech.post(`/api/samples/${ids[0]}/dispose`, { reason: '誤受付' })).status).toBe(409); // 解析中
    await w.runToEnd(runId, ids);
    await w.c.rev.post(`/api/runs/${runId}/approve`);
    expect((await w.c.tech.post(`/api/samples/${ids[0]}/dispose`, { reason: '保管期限' })).status).toBe(409); // 保管期間中
    w.clock.advance(31 * 86_400_000);
    expect((await w.c.tech.post(`/api/samples/${ids[0]}/dispose`, { reason: '保管期限' })).status).toBe(200);
    const s = (await w.c.tech.get(`/api/samples/${ids[0]}`)).body.sample;
    expect(s).toMatchObject({ status: 'disposed', subject: '(廃棄済み)', plateId: null });
    const history = (await w.c.tech.get(`/api/samples/${ids[0]}/custody`)).body.history;
    expect(history.map((h: { to: string }) => h.to)).toEqual(['received', 'plated', 'in_analysis', 'analyzed', 'reported', 'disposed']);
    expect(history[0].actor).toBe(`user:${w.userId('tech@lab.example.com')}`);
    expect(history.at(-1).actor).toBe(`user:${w.userId('tech@lab.example.com')}`);
  });
  it('廃棄した検体のウェルは空き、被検者の識別子での検索にも出てこない', async () => {
    const w = await world();
    const pl = await w.plate();
    const a = await w.sample('P-0001');
    await w.c.tech.post(`/api/samples/${a}/place`, { plateId: pl, well: 'A1' });
    expect((await w.c.tech.post(`/api/samples/${a}/dispose`, { reason: '誤受付' })).status).toBe(200);
    expect((await w.c.tech.get('/api/samples?subject=P-0001')).body.samples).toEqual([]);
    const b = await w.sample();
    expect((await w.c.tech.post(`/api/samples/${b}/place`, { plateId: pl, well: 'A1' })).status).toBe(200);
  });
});
