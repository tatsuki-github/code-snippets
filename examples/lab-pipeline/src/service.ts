import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { blindIndex, createFieldCipher, maskTail } from './lib/fieldCrypto';
import { hashOf } from './lib/canonicalJson';
import { issueNumber, nextSequence } from './lib/documentNumber';
import { parseSampleId, parseWell, plateCapacity, sampleId, type PlateFormat } from './lib/labIds';
import { initialRuns, markStarted, onFinished, readySteps, runStatus, validateDag, type Runs, type StepDef } from './lib/workflowDag';
import { defineMachine, TransitionError } from './lib/stateMachine';

export class LabError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict' | 'duplicate_run' | 'lease_lost', message: string, public readonly details?: unknown) {
    super(message);
    this.name = 'LabError';
  }
}
export type Actor = { userId: number; role: 'admin' | 'tech' | 'reviewer' | 'worker' };
export type Config = { now?: () => Date; cipherKey: string; indexSecret: string; leaseMs?: number; retentionDays?: number };

/** 検体の状態遷移。ここに無い遷移(例: 解析中の検体の廃棄)は実行できない。 */
export const sampleFlow = defineMachine<'received' | 'plated' | 'in_analysis' | 'qc_failed' | 'analyzed' | 'reported' | 'disposed', 'place' | 'start' | 'qc_fail' | 'finish' | 'abort' | 'report' | 'dispose' | 'unplace', undefined>({
  initial: 'received', final: ['disposed'],
  transitions: [
    { from: 'received', event: 'place', to: 'plated' },
    { from: ['plated', 'qc_failed'], event: 'start', to: 'in_analysis' },
    { from: 'plated', event: 'unplace', to: 'received' },
    { from: 'in_analysis', event: 'qc_fail', to: 'qc_failed' },
    { from: 'in_analysis', event: 'finish', to: 'analyzed' },
    { from: 'in_analysis', event: 'abort', to: 'plated' },   // 装置の障害などで失敗(検体に問題は無い)→ プレートに戻して再解析できる
    { from: 'analyzed', event: 'report', to: 'reported' },
    { from: 'analyzed', event: 'start', to: 'in_analysis' },  // 再解析
    { from: ['received', 'plated', 'qc_failed', 'reported'], event: 'dispose', to: 'disposed' },
  ],
});

const LEASE_RETRIES = 3;
type Row = Record<string, any>;
export function createService(db: DatabaseSync, cfg: Config) {
  const now = cfg.now ?? (() => new Date());
  const leaseMs = cfg.leaseMs ?? 5 * 60_000;
  const retentionDays = cfg.retentionDays ?? 30;
  const cipher = createFieldCipher([{ id: 'k1', key: cfg.cipherKey }], 'k1');
  const iso = () => now().toISOString();
  const need = (a: Actor, ...roles: Actor['role'][]) => { if (a.role !== 'admin' && !roles.includes(a.role)) throw new LabError('forbidden', 'この操作を行う権限がありません'); };
  /** 書き込みはすべて「操作者つき・1 トランザクション」(監査ログに誰がやったかが残る)。 */
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const to = (s: Parameters<typeof sampleFlow.next>[0], e: Parameters<typeof sampleFlow.next>[1]) => {
    try { return sampleFlow.next(s, e); } catch (err) { if (err instanceof TransitionError) throw new LabError('conflict', `検体は現在「${s}」のため、この操作はできません`); throw err; }
  };

  // ---- パイプライン(版ごとに不変) ----
  const stepsOf = (p: Row) => JSON.parse(p.steps) as StepDef[];
  const createPipeline = (a: Actor, i: { name: string; steps: StepDef[]; params: Record<string, unknown> }) => {
    need(a);
    const problems = validateDag(i.steps);
    if (problems.length) throw new LabError('invalid', 'パイプラインの定義に問題があります', problems);
    return write(a, () => {
      const version = ((db.prepare('SELECT MAX(version) AS v FROM pipelines WHERE name = ?').get(i.name) as Row).v ?? 0) + 1;
      const id = randomUUID();
      db.prepare('INSERT INTO pipelines (id, name, version, steps, params, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, i.name, version, JSON.stringify(i.steps), JSON.stringify(i.params), a.userId, iso());
      return { id, name: i.name, version };
    });
  };
  const pipelineRow = (id: string) => { const p = db.prepare('SELECT * FROM pipelines WHERE id = ?').get(id) as Row | undefined; if (!p) throw new LabError('not_found', 'パイプラインが見つかりません'); return p; };

  // ---- プレート・検体 ----
  const createPlate = (a: Actor, i: { name: string; format: PlateFormat }) => {
    need(a, 'tech');
    return write(a, () => {
      try {
        const id = randomUUID();
        db.prepare('INSERT INTO plates (id, name, format, created_by, created_at) VALUES (?, ?, ?, ?, ?)').run(id, i.name, i.format, a.userId, iso());
        return { id, name: i.name, format: i.format };
      } catch (e) { if (/UNIQUE/.test(String(e))) throw new LabError('conflict', '同じ名前のプレートがあります'); throw e; }
    });
  };
  const normSubject = (s: string) => s.normalize('NFKC').replace(/\s+/g, '').toUpperCase();
  const idx = (subject: string) => blindIndex(cfg.indexSecret, normSubject(subject));

  const receiveSample = (a: Actor, i: { subject: string; kind: 'blood' | 'saliva' | 'tissue' }) => {
    need(a, 'tech');
    return write(a, () => {
      const seq = nextSequence(db, 'sample'); // トランザクションごと取り消されれば番号も戻る
      const id = sampleId(seq);
      db.prepare("INSERT INTO samples (id, seq, subject_enc, subject_idx, kind, status, received_by, received_at) VALUES (?, ?, ?, ?, ?, 'received', ?, ?)")
        .run(id, seq, cipher.encrypt(i.subject, `sample:${id}`), idx(i.subject), i.kind, a.userId, iso());
      return { id, status: 'received' as const };
    });
  };
  const sampleRow = (rawId: string) => {
    const p = parseSampleId(rawId);
    if (!p) throw new LabError('invalid', '検体 ID が正しくありません(入力ミスの可能性があります)');
    const s = db.prepare('SELECT * FROM samples WHERE id = ?').get(p.id) as Row | undefined;
    if (!s) throw new LabError('not_found', '検体が見つかりません');
    return s;
  };
  const publicSample = (s: Row, o: { reveal?: boolean } = {}) => {
    let subject: string;
    if (s.status === 'disposed') subject = '(廃棄済み)';
    else { const plain = cipher.decrypt(s.subject_enc, `sample:${s.id}`); subject = o.reveal ? plain : maskTail(plain, 2); }
    return { id: s.id, kind: s.kind, status: s.status, subject, plateId: s.plate_id, well: s.well, receivedAt: s.received_at, reportedAt: s.reported_at };
  };
  const placeSample = (a: Actor, rawId: string, i: { plateId: string; well: string }) => {
    need(a, 'tech');
    return write(a, () => {
      const s = sampleRow(rawId);
      const plate = db.prepare('SELECT * FROM plates WHERE id = ?').get(i.plateId) as Row | undefined;
      if (!plate) throw new LabError('not_found', 'プレートが見つかりません');
      const well = parseWell(i.well, plate.format);
      if (!well) throw new LabError('invalid', `ウェル位置が正しくありません(${plate.format} 穴プレート)`);
      const next = to(s.status, 'place');
      try {
        db.prepare('UPDATE samples SET status = ?, plate_id = ?, well = ? WHERE id = ?').run(next, plate.id, well.label, s.id);
      } catch (e) { if (/UNIQUE/.test(String(e))) throw new LabError('conflict', `ウェル ${well.label} には別の検体が置かれています`); throw e; }
      return publicSample(sampleRow(s.id));
    });
  };
  const getSample = (a: Actor, rawId: string) => { need(a, 'tech', 'reviewer'); return publicSample(sampleRow(rawId), { reveal: a.role !== 'reviewer' }); };
  const findBySubject = (a: Actor, subject: string) => {
    need(a, 'tech', 'reviewer');
    return (db.prepare("SELECT * FROM samples WHERE subject_idx = ? AND status <> 'disposed' ORDER BY seq").all(idx(subject)) as Row[]).map((s) => publicSample(s));
  };
  /** 検体の履歴(受付 → 配置 → 解析 → 報告 → 廃棄)。監査ログから、いつ・誰が・何をしたかを返す。 */
  const custody = (a: Actor, rawId: string) => {
    need(a, 'tech', 'reviewer');
    const s = sampleRow(rawId);
    return (db.prepare("SELECT action, old_values, new_values, actor, changed_at FROM audit_log WHERE table_name = 'samples' AND row_id = ? ORDER BY id").all(s.id) as Row[])
      .map((r) => ({ action: r.action, from: r.old_values ? JSON.parse(r.old_values).status : null, to: JSON.parse(r.new_values).status, actor: r.actor, at: r.changed_at }));
  };
  const dispose = (a: Actor, rawId: string, reason: string) => {
    need(a, 'tech');
    return write(a, () => {
      const s = sampleRow(rawId);
      const next = to(s.status, 'dispose');
      if (s.status === 'reported') {
        const days = (now().getTime() - new Date(s.reported_at).getTime()) / 86_400_000;
        if (days < retentionDays) throw new LabError('conflict', `報告後 ${retentionDays} 日間は保管が必要です(あと ${Math.ceil(retentionDays - days)} 日)`);
      }
      // 被検者の情報は廃棄と同時に消す(暗号文を別の値に置き換え、索引も消す)。行そのもの(履歴)は残す
      db.prepare('UPDATE samples SET status = ?, plate_id = NULL, well = NULL, subject_enc = ?, subject_idx = ?, disposed_reason = ? WHERE id = ?')
        .run(next, cipher.encrypt('(disposed)', `sample:${s.id}`), '', reason, s.id);
      return { id: s.id, status: next };
    });
  };

  // ---- 実行(run) ----
  const createRun = (a: Actor, i: { pipelineId: string; plateId: string; referenceGenome: string }) => {
    need(a, 'tech');
    return write(a, () => {
      const p = pipelineRow(i.pipelineId);
      const plate = db.prepare('SELECT * FROM plates WHERE id = ?').get(i.plateId) as Row | undefined;
      if (!plate) throw new LabError('not_found', 'プレートが見つかりません');
      const placed = db.prepare("SELECT id, well, status FROM samples WHERE plate_id = ? ORDER BY id").all(plate.id) as Row[];
      const ready = placed.filter((s) => s.status === 'plated' || s.status === 'qc_failed' || s.status === 'analyzed');
      const excluded = placed.filter((s) => !ready.includes(s));
      if (ready.length === 0) throw new LabError('invalid', 'このプレートには解析できる検体がありません');
      if (ready.length > plateCapacity(plate.format)) throw new LabError('invalid', '検体数がプレートの容量を超えています');
      // 再現性の指紋: 入力(検体とウェル)・パイプラインの版と定義・参照ゲノム。同じ指紋の実行が(失敗以外で)あれば二重実行として止める
      const manifest = { pipeline: { name: p.name, version: p.version, hash: hashOf({ steps: JSON.parse(p.steps), params: JSON.parse(p.params) }) }, referenceGenome: i.referenceGenome, samples: ready.map((s) => ({ id: s.id, well: s.well })) };
      const manifestHash = hashOf(manifest);
      const dup = db.prepare("SELECT number FROM runs WHERE manifest_hash = ? AND status <> 'failed'").get(manifestHash) as Row | undefined;
      if (dup) throw new LabError('duplicate_run', `同じ内容の実行 ${dup.number} があります`);
      const id = randomUUID();
      const { number } = issueNumber(db, { prefix: 'RUN', period: 'month', width: 4 }, now());
      db.prepare("INSERT INTO runs (id, number, pipeline_id, reference_genome, manifest, manifest_hash, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)")
        .run(id, number, p.id, i.referenceGenome, JSON.stringify(manifest), manifestHash, a.userId, iso());
      for (const st of stepsOf(p)) db.prepare("INSERT INTO run_steps (run_id, step_id, state, attempts) VALUES (?, ?, 'pending', 0)").run(id, st.id);
      for (const s of ready) {
        db.prepare('INSERT INTO run_samples (run_id, sample_id, well) VALUES (?, ?, ?)').run(id, s.id, s.well);
        db.prepare('UPDATE samples SET status = ? WHERE id = ?').run(to(s.status, 'start'), s.id);
      }
      return { id, number, samples: ready.length, excluded: excluded.map((s) => ({ id: s.id, reason: `状態が ${s.status} のため対象外` })) };
    });
  };

  const runsOf = (runId: string): Runs => Object.fromEntries((db.prepare('SELECT step_id, state, attempts, not_before FROM run_steps WHERE run_id = ?').all(runId) as Row[]).map((r) => [r.step_id, { state: r.state, attempts: r.attempts, notBefore: r.not_before ?? undefined }]));
  const saveStep = (runId: string, stepId: string, r: Runs[string], extra: { lease?: number | null; worker?: string | null; metrics?: unknown; error?: string | null; started?: boolean; finished?: boolean } = {}) => {
    db.prepare(`UPDATE run_steps SET state = ?, attempts = ?, not_before = ?, lease_until = ?, worker = ?, metrics = COALESCE(?, metrics), error = ?, started_at = CASE WHEN ? THEN ? ELSE started_at END, finished_at = CASE WHEN ? THEN ? ELSE finished_at END WHERE run_id = ? AND step_id = ?`)
      .run(r.state, r.attempts, r.notBefore ?? null, extra.lease ?? null, extra.worker ?? null, extra.metrics === undefined ? null : JSON.stringify(extra.metrics), extra.error ?? null, extra.started ? 1 : 0, iso(), extra.finished ? 1 : 0, iso(), runId, stepId);
  };
  /** 状態だけを書き換える(下流が skipped になった、再試行待ちになった等)。他の処理の貸し出し情報(lease/worker)には触れない。 */
  const setState = (runId: string, before: Runs, after: Runs, except: string) => {
    for (const [id, run] of Object.entries(after)) if (id !== except && (run.state !== before[id]?.state || run.attempts !== before[id]?.attempts)) db.prepare('UPDATE run_steps SET state = ?, attempts = ?, not_before = ? WHERE run_id = ? AND step_id = ?').run(run.state, run.attempts, run.notBefore ?? null, runId, id);
  };
  const stepsOfRun = (runId: string) => stepsOf(pipelineRow((db.prepare('SELECT pipeline_id FROM runs WHERE id = ?').get(runId) as Row).pipeline_id));
  const settle = (runId: string, steps: StepDef[], runs: Runs, qcFailed: boolean) => {
    const st = runStatus(steps, runs);
    const cur = (db.prepare('SELECT status FROM runs WHERE id = ?').get(runId) as Row).status;
    if (st === cur) return;
    db.prepare('UPDATE runs SET status = ?, finished_at = ? WHERE id = ?').run(st, st === 'succeeded' || st === 'failed' ? iso() : null, runId);
    if (st === 'failed') {
      for (const s of db.prepare('SELECT sample_id FROM run_samples WHERE run_id = ? AND excluded_reason IS NULL').all(runId) as Row[]) {
        const row = sampleRow(s.sample_id);
        if (row.status === 'in_analysis') db.prepare('UPDATE samples SET status = ? WHERE id = ?').run(to(row.status, qcFailed ? 'qc_fail' : 'abort'), row.id);
      }
    }
  };

  /** 期限切れの貸し出し(ワーカーが落ちた)を失敗として扱い、再試行の対象に戻す。claim の前に必ず呼ばれる。 */
  const reapExpired = () => {
    const nowMs = now().getTime();
    const expired = db.prepare("SELECT run_id, step_id FROM run_steps WHERE state = 'running' AND lease_until < ?").all(nowMs) as Row[];
    for (const e of expired) {
      const steps = stepsOfRun(e.run_id);
      const before = runsOf(e.run_id);
      // ワーカーの異常終了は処理そのものの失敗ではないので、再試行の指定が 0 でも最低 LEASE_RETRIES 回までは引き継がせる
      const r = onFinished(steps.map((s) => ({ ...s, retries: Math.max(s.retries ?? 0, LEASE_RETRIES) })), before, e.step_id, 'failed', { nowMs, backoffMs: () => 0 });
      saveStep(e.run_id, e.step_id, r.runs[e.step_id]!, { error: 'lease expired', finished: true });
      setState(e.run_id, before, r.runs, e.step_id);
      settle(e.run_id, steps, r.runs, false);
    }
    return expired.length;
  };
  const claim = (a: Actor, workerName: string) => {
    need(a, 'worker');
    return write(a, () => {
      reapExpired();
      const nowMs = now().getTime();
      for (const run of db.prepare("SELECT id, pipeline_id FROM runs WHERE status IN ('pending', 'running') ORDER BY created_at, id").all() as Row[]) {
        const p = pipelineRow(run.pipeline_id);
        const steps = stepsOf(p), runs = runsOf(run.id);
        const [stepId] = readySteps(steps, runs, nowMs);
        if (!stepId) continue;
        const started = markStarted(steps, runs, stepId, nowMs);
        saveStep(run.id, stepId, started[stepId]!, { lease: nowMs + leaseMs, worker: workerName, started: true });
        db.prepare("UPDATE runs SET status = 'running' WHERE id = ? AND status = 'pending'").run(run.id);
        const manifest = JSON.parse((db.prepare('SELECT manifest FROM runs WHERE id = ?').get(run.id) as Row).manifest);
        return { runId: run.id, stepId, attempt: started[stepId]!.attempts, leaseUntil: nowMs + leaseMs, params: JSON.parse(p.params), manifest };
      }
      return null;
    });
  };
  /** この処理の貸し出しが自分のものか確認する(期限切れ・他のワーカーに渡った後の報告は受けない)。 */
  const owned = (runId: string, stepId: string, workerName: string) => {
    const s = db.prepare('SELECT * FROM run_steps WHERE run_id = ? AND step_id = ?').get(runId, stepId) as Row | undefined;
    if (!s) throw new LabError('not_found', '処理が見つかりません');
    if (s.state !== 'running' || s.worker !== workerName || s.lease_until < now().getTime()) throw new LabError('lease_lost', 'この処理の実行権は失効しています。最初から取り直してください');
    return s;
  };
  const heartbeat = (a: Actor, workerName: string, runId: string, stepId: string) => {
    need(a, 'worker');
    return write(a, () => { owned(runId, stepId, workerName); const until = now().getTime() + leaseMs; db.prepare('UPDATE run_steps SET lease_until = ? WHERE run_id = ? AND step_id = ?').run(until, runId, stepId); return { leaseUntil: until }; });
  };
  type Outcome = { outcome: 'succeeded' } | { outcome: 'failed'; error: string; qc?: boolean };
  const complete = (a: Actor, workerName: string, runId: string, stepId: string, o: Outcome & { metrics?: unknown; results?: { sampleId: string; summary: Record<string, unknown> }[] }) => {
    need(a, 'worker');
    return write(a, () => {
      owned(runId, stepId, workerName);
      const steps = stepsOfRun(runId);
      const runs = runsOf(runId);
      const res = onFinished(steps, runs, stepId, o.outcome, { nowMs: now().getTime(), retryable: o.outcome === 'failed' ? !o.qc : undefined });
      const status = runStatus(steps, res.runs);
      if (status === 'succeeded') {
        // 最後の処理が成功したときに、検体ごとの結果を必須にする(結果の無い「成功」を作らない)
        const members = (db.prepare('SELECT sample_id FROM run_samples WHERE run_id = ? AND excluded_reason IS NULL').all(runId) as Row[]).map((r) => r.sample_id);
        const given = new Set((o.results ?? []).map((r) => r.sampleId));
        const missing = members.filter((m) => !given.has(m)), extra = [...given].filter((g) => !members.includes(g));
        if (missing.length || extra.length) throw new LabError('invalid', '結果が検体と一致しません', { missing, extra });
        for (const r of o.results!) {
          db.prepare('UPDATE results SET superseded = 1 WHERE sample_id = ? AND run_id <> ?').run(r.sampleId, runId);
          db.prepare('INSERT INTO results (run_id, sample_id, summary) VALUES (?, ?, ?)').run(runId, r.sampleId, JSON.stringify(r.summary));
          db.prepare('UPDATE samples SET status = ? WHERE id = ?').run(to('in_analysis', 'finish'), r.sampleId);
        }
      }
      saveStep(runId, stepId, res.runs[stepId]!, { metrics: o.metrics, error: o.outcome === 'failed' ? o.error : null, finished: !res.retried });
      setState(runId, runs, res.runs, stepId);
      settle(runId, steps, res.runs, o.outcome === 'failed' && !!o.qc);
      return { stepState: res.runs[stepId]!.state, retried: res.retried, runStatus: status };
    });
  };
  const reap = (a: Actor) => { need(a); return write(a, reapExpired); };

  // ---- 承認(報告) ----
  const approve = (a: Actor, runId: string) => {
    need(a, 'reviewer');
    return write(a, () => {
      const r = db.prepare('SELECT * FROM runs WHERE id = ?').get(runId) as Row | undefined;
      if (!r) throw new LabError('not_found', '実行が見つかりません');
      if (r.status !== 'succeeded') throw new LabError('conflict', '解析が成功していない実行は承認できません');
      if (r.report_status === 'approved') throw new LabError('conflict', 'すでに承認されています');
      if ((db.prepare('SELECT COUNT(*) AS n FROM results WHERE run_id = ? AND superseded = 1').get(runId) as Row).n > 0) throw new LabError('conflict', '新しい解析結果に置き換えられているため、この実行は報告できません');
      if (r.created_by === a.userId) throw new LabError('forbidden', '自分が開始した実行は承認できません(職務分掌)');
      db.prepare("UPDATE runs SET report_status = 'approved', approved_by = ? WHERE id = ?").run(a.userId, runId);
      db.prepare('UPDATE results SET final = 1 WHERE run_id = ?').run(runId);
      for (const s of db.prepare('SELECT sample_id FROM run_samples WHERE run_id = ?').all(runId) as Row[]) {
        const row = sampleRow(s.sample_id);
        if (row.status === 'analyzed') db.prepare('UPDATE samples SET status = ?, reported_at = ? WHERE id = ?').run(to(row.status, 'report'), iso(), row.id);
      }
      return getRun(a, runId);
    });
  };
  const getRun = (a: Actor, runId: string) => {
    need(a, 'tech', 'reviewer', 'worker');
    const r = db.prepare('SELECT r.*, p.name AS pipeline_name, p.version AS pipeline_version FROM runs r JOIN pipelines p ON p.id = r.pipeline_id WHERE r.id = ?').get(runId) as Row | undefined;
    if (!r) throw new LabError('not_found', '実行が見つかりません');
    return {
      id: r.id, number: r.number, status: r.status, reportStatus: r.report_status, approvedBy: r.approved_by, pipeline: `${r.pipeline_name}@${r.pipeline_version}`, referenceGenome: r.reference_genome, manifestHash: r.manifest_hash, createdAt: r.created_at, finishedAt: r.finished_at,
      steps: (db.prepare('SELECT step_id, state, attempts, worker, error, metrics FROM run_steps WHERE run_id = ? ORDER BY rowid').all(runId) as Row[]).map((s) => ({ id: s.step_id, state: s.state, attempts: s.attempts, worker: s.worker, error: s.error, metrics: s.metrics ? JSON.parse(s.metrics) : null })),
      results: (db.prepare('SELECT sample_id, summary, final, superseded FROM results WHERE run_id = ? ORDER BY sample_id').all(runId) as Row[]).map((x) => ({ sampleId: x.sample_id, summary: JSON.parse(x.summary), final: !!x.final, superseded: !!x.superseded })),
    };
  };
  /** 検体の最新の確定結果(再解析で置き換わった古い結果は返さない)。 */
  const latestResult = (a: Actor, rawId: string) => {
    need(a, 'tech', 'reviewer');
    const s = sampleRow(rawId);
    const r = db.prepare('SELECT run_id, summary FROM results WHERE sample_id = ? AND final = 1 AND superseded = 0').get(s.id) as Row | undefined;
    return r ? { runId: r.run_id, summary: JSON.parse(r.summary) } : null;
  };
  return { createPipeline, createPlate, receiveSample, placeSample, getSample, findBySubject, custody, dispose, createRun, claim, heartbeat, complete, reap, approve, getRun, latestResult };
}
