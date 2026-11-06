import type { DatabaseSync } from 'node:sqlite';
import { HttpError } from './lib/httpApp';
import { transaction } from './lib/sqliteDb';
import { appendEvent, verifyChain, type Anchor } from './lib/hashChain';
import { canonicalize, diffJson, hashOf } from './lib/canonicalJson';
import { decideGate, describeFinding, KERNEL_VERSION, runKernel, type CaseInput, type EvalResult, type GateDecision, type GateMode, type RulePackage } from './kernel/kernel';
import type { Json } from './lib/ruleExpr';
import { assertCaseInput, validateCaseInput } from './schema';
import { canonicalOrder, normalizeCase, type LenderMaster, type NormalizeIssue, type ProcedureSets, type RawCase } from './normalize';
import { checkCompatibility, lintPackage, packageHash, packageShapeIssues, selectPackage, signPackage, verifySignature } from './lib/rulePackage';

export type Principal = { userId: number; email: string; role: string; tenantId: string; qualified: boolean };
export type ServiceConfig = { db: DatabaseSync; signingKey: string; now: () => Date; maxExceptionDays?: number };

type CaseRow = { tenant_id: string; id: string; title: string; gate_mode: GateMode; package_id: string; lender_master_version: string; procedure_sets_version: string; created_by: number; created_at: string };
type RunRow = { tenant_id: string; id: number; case_id: string; input_version: number; package_id: string; package_version: string; package_hash: string; kernel_version: string; result_json: string; result_hash: string; overall: string; created_by: number; created_at: string; frozen_at: string | null; frozen_by: number | null };
type PkgRow = { id: string; version: string; effective_from: string; body_json: string; hash: string; signature: string; change_class: string };

const jstDate = (d: Date): string => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

export function createService(cfg: ServiceConfig) {
  const { db } = cfg;
  const nowIso = () => cfg.now().toISOString();
  const maxExceptionMs = (cfg.maxExceptionDays ?? 30) * 86_400_000;
  const nextId = (table: string) => (db.prepare(`SELECT COALESCE(MAX(id), 0) + 1 AS n FROM ${table}`).get() as { n: number }).n;
  const log = (p: Principal, type: string, subject: string, payload: unknown): Anchor => appendEvent(db, p.tenantId, { at: nowIso(), actor: `user:${p.userId}`, type, subject, payload });
  const need = <T>(v: T | undefined | null, what: string): T => { if (v === undefined || v === null) throw new HttpError(404, `${what}が見つかりません`, 'not_found'); return v; };

  // ---------------------------------------------------------------- 参照表・ルールパッケージ
  function registerReference(p: Principal, kind: 'lender_master' | 'procedure_sets', version: string, body: unknown) {
    const text = canonicalize(body as Json); // 形が壊れていれば例外（422 に変換される）
    return transaction(db, () => {
      try {
        db.prepare('INSERT INTO reference_tables (tenant_id, kind, version, body_json, hash, approved_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(p.tenantId, kind, version, text, hashOf(body), p.userId, nowIso());
      } catch (e) {
        if (/UNIQUE|PRIMARY/.test((e as Error).message)) throw new HttpError(409, `${kind} ${version} は登録済みです（参照表は更新できません。新しい版を登録してください）`, 'version_exists');
        throw e;
      }
      log(p, 'reference.registered', `${kind}@${version}`, { hash: hashOf(body) });
      return { kind, version, hash: hashOf(body) };
    });
  }
  const loadReference = <T>(tenantId: string, kind: string, version: string): T => {
    const r = db.prepare('SELECT body_json, hash FROM reference_tables WHERE tenant_id = ? AND kind = ? AND version = ?').get(tenantId, kind, version) as { body_json: string; hash: string } | undefined;
    if (!r) throw new HttpError(422, `参照表 ${kind}@${version} が登録されていません`, 'reference_missing');
    const body = JSON.parse(r.body_json) as T;
    if (hashOf(body) !== r.hash) throw new HttpError(500, '参照表のハッシュが一致しません（改ざんの疑い）', 'reference_tampered');
    return body;
  };

  function registerPackage(p: Principal, body: unknown) {
    const shape = packageShapeIssues(body);
    if (shape.length) throw new HttpError(422, 'ルールパッケージの形式が不正です', 'package_invalid', shape);
    const pkg = body as RulePackage;
    const issues = lintPackage(pkg);
    if (issues.length) throw new HttpError(422, 'ルールパッケージに誤りがあります', 'package_invalid', issues);
    return transaction(db, () => {
      const rows = db.prepare('SELECT * FROM rule_packages WHERE tenant_id = ? AND id = ?').all(p.tenantId, pkg.id) as PkgRow[];
      const prevRow = rows.length ? rows.reduce((a, b) => (cmpVer(b.version, a.version) > 0 ? b : a)) : null;
      if (rows.some((r) => r.version === pkg.version)) throw new HttpError(409, `版 ${pkg.version} は登録済みです（登録済みの版は変更できません）`, 'version_exists');
      const compat = checkCompatibility(prevRow ? { pkg: JSON.parse(prevRow.body_json) as RulePackage } : null, pkg);
      if (!compat.ok) throw new HttpError(422, compat.reason, 'incompatible_version', compat.diff);
      const hash = packageHash(pkg);
      db.prepare('INSERT INTO rule_packages (tenant_id, id, version, effective_from, body_json, hash, signature, change_class, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(p.tenantId, pkg.id, pkg.version, pkg.effectiveFrom, canonicalize(pkg as unknown as Json), hash, signPackage(cfg.signingKey, hash), compat.diff.changeClass, p.userId, nowIso());
      log(p, 'package.registered', `${pkg.id}@${pkg.version}`, { hash, changeClass: compat.diff.changeClass, diff: compat.diff });
      return { id: pkg.id, version: pkg.version, hash, diff: compat.diff };
    });
  }
  const cmpVer = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); return (x[0]! - y[0]!) || (x[1]! - y[1]!) || (x[2]! - y[2]!); };
  /** 署名とハッシュを確認してから返す。DB が書き換えられていれば実行しない。 */
  function loadPackage(tenantId: string, row: PkgRow): RulePackage {
    const pkg = JSON.parse(row.body_json) as RulePackage;
    if (packageHash(pkg) !== row.hash || !verifySignature(cfg.signingKey, row.hash, row.signature)) throw new HttpError(500, `ルールパッケージ ${row.id}@${row.version} の署名またはハッシュが一致しません（改ざんの疑い）。実行を中止しました`, 'package_tampered');
    return pkg;
  }
  const packageRows = (tenantId: string, id: string) => db.prepare('SELECT * FROM rule_packages WHERE tenant_id = ? AND id = ?').all(tenantId, id) as PkgRow[];

  // ---------------------------------------------------------------- 案件・入力
  function normalizeFor(c: CaseRow, raw: RawCase): { input: CaseInput; issues: NormalizeIssue[] } {
    const master = loadReference<LenderMaster>(c.tenant_id, 'lender_master', c.lender_master_version);
    const procedureSets = loadReference<ProcedureSets>(c.tenant_id, 'procedure_sets', c.procedure_sets_version);
    return normalizeCase(raw, { asOf: jstDate(cfg.now()), master, procedureSets });
  }
  const latestInput = (tenantId: string, caseId: string) => db.prepare('SELECT version, input_json, input_hash FROM case_inputs WHERE tenant_id = ? AND case_id = ? ORDER BY version DESC LIMIT 1').get(tenantId, caseId) as { version: number; input_json: string; input_hash: string } | undefined;
  const addInput = (p: Principal, caseId: string, input: CaseInput): { version: number; hash: string; reused: boolean } => {
    const issues = validateCaseInput(input);
    if (issues.length) throw new HttpError(422, '入力がスキーマに適合しません', 'schema_invalid', issues);
    const hash = hashOf(input);
    const last = latestInput(p.tenantId, caseId);
    if (last && last.input_hash === hash) return { version: last.version, hash, reused: true };
    const version = (last?.version ?? 0) + 1;
    db.prepare('INSERT INTO case_inputs (tenant_id, case_id, version, input_json, input_hash, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(p.tenantId, caseId, version, canonicalize(input as unknown as Json), hash, p.userId, nowIso());
    return { version, hash, reused: false };
  };
  const getCase = (tenantId: string, caseId: string): CaseRow => need(db.prepare('SELECT * FROM cases WHERE tenant_id = ? AND id = ?').get(tenantId, caseId) as CaseRow | undefined, '案件');

  function createCase(p: Principal, o: { caseId: string; title: string; gateMode: GateMode; packageId: string; lenderMasterVersion: string; procedureSetsVersion: string; raw: RawCase }) {
    return transaction(db, () => {
      if (!packageRows(p.tenantId, o.packageId).length) throw new HttpError(422, `ルールパッケージ ${o.packageId} が登録されていません`, 'package_missing');
      try {
        db.prepare('INSERT INTO cases (tenant_id, id, title, gate_mode, package_id, lender_master_version, procedure_sets_version, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(p.tenantId, o.caseId, o.title, o.gateMode, o.packageId, o.lenderMasterVersion, o.procedureSetsVersion, p.userId, nowIso());
      } catch (e) {
        if (/UNIQUE|PRIMARY/.test((e as Error).message)) throw new HttpError(409, '同じ案件IDが既にあります', 'case_exists');
        throw e;
      }
      const c = getCase(p.tenantId, o.caseId);
      const { input, issues } = normalizeFor(c, { ...o.raw, caseId: o.caseId });
      if (issues.length) throw new HttpError(422, '取込データに誤りがあります', 'import_invalid', issues);
      const v = addInput(p, o.caseId, input);
      log(p, 'case.created', o.caseId, { gateMode: o.gateMode, packageId: o.packageId, inputVersion: v.version, inputHash: v.hash });
      return { caseId: o.caseId, inputVersion: v.version, inputHash: v.hash };
    });
  }
  /** 取込データの差し替え。dryRun なら検証結果だけ返して保存しない。 */
  function replaceInput(p: Principal, caseId: string, raw: RawCase, dryRun: boolean) {
    return transaction(db, () => {
      const c = getCase(p.tenantId, caseId);
      const { input, issues } = normalizeFor(c, { ...raw, caseId });
      if (issues.length) throw new HttpError(422, '取込データに誤りがあります', 'import_invalid', issues);
      const schemaIssues = validateCaseInput(input);
      if (schemaIssues.length) throw new HttpError(422, '入力がスキーマに適合しません', 'schema_invalid', schemaIssues);
      if (dryRun) return { dryRun: true, wouldBeHash: hashOf(input), pendingFields: countTags(input as unknown as Json) };
      const v = addInput(p, caseId, input);
      log(p, 'input.imported', caseId, { inputVersion: v.version, inputHash: v.hash, reused: v.reused });
      return { dryRun: false, inputVersion: v.version, inputHash: v.hash, reused: v.reused };
    });
  }

  // ---------------------------------------------------------------- レビュー（FR-14）
  function createReview(p: Principal, caseId: string, o: { id: string; itemId: string; dueDate: string; question: string }) {
    return transaction(db, () => {
      getCase(p.tenantId, caseId);
      try {
        db.prepare('INSERT INTO review_tasks (tenant_id, case_id, id, item_id, due_date, question, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(p.tenantId, caseId, o.id, o.itemId, o.dueDate, o.question, p.userId, nowIso());
      } catch (e) {
        if (/UNIQUE|PRIMARY/.test((e as Error).message)) throw new HttpError(409, '同じレビューIDが既にあります', 'review_exists');
        throw e;
      }
      log(p, 'review.created', `${caseId}/${o.id}`, { itemId: o.itemId, dueDate: o.dueDate });
      return { id: o.id };
    });
  }
  function answerReview(p: Principal, caseId: string, id: string, answer: string) {
    return transaction(db, () => {
      const r = need(db.prepare('SELECT * FROM review_tasks WHERE tenant_id = ? AND case_id = ? AND id = ?').get(p.tenantId, caseId, id) as { status: string } | undefined, 'レビュー');
      if (r.status === 'approved') throw new HttpError(409, '承認済みのレビューは変更できません', 'review_final');
      db.prepare("UPDATE review_tasks SET status = 'answered', answer = ?, answered_by = ?, approved_by = NULL, approved_at = NULL, approver_qualified = NULL, version = version + 1 WHERE tenant_id = ? AND case_id = ? AND id = ?").run(answer, p.userId, p.tenantId, caseId, id);
      log(p, 'review.answered', `${caseId}/${id}`, { by: p.userId });
      return { id, status: 'answered' };
    });
  }
  function approveReview(p: Principal, caseId: string, id: string) {
    return transaction(db, () => {
      const r = need(db.prepare('SELECT * FROM review_tasks WHERE tenant_id = ? AND case_id = ? AND id = ?').get(p.tenantId, caseId, id) as { status: string; answered_by: number | null } | undefined, 'レビュー');
      if (r.status !== 'answered') throw new HttpError(409, '回答済みのレビューだけ承認できます', 'review_not_answered');
      if (r.answered_by === p.userId) throw new HttpError(403, '回答者本人は承認できません', 'self_approval');
      db.prepare("UPDATE review_tasks SET status = 'approved', approved_by = ?, approved_at = ?, approver_qualified = ?, version = version + 1 WHERE tenant_id = ? AND case_id = ? AND id = ?").run(p.userId, nowIso(), p.qualified ? 1 : 0, p.tenantId, caseId, id);
      log(p, 'review.approved', `${caseId}/${id}`, { by: p.userId, qualified: p.qualified });
      return { id, status: 'approved', qualified: p.qualified };
    });
  }

  // ---------------------------------------------------------------- 実行
  /** 取込済みの入力に、レビューの現在状況（期限超過は今日の日付で確定）を重ねた「今回の実行の入力」を作る。 */
  function buildRunInput(p: Principal, caseId: string): CaseInput {
    const last = need(latestInput(p.tenantId, caseId), '入力');
    const base = JSON.parse(last.input_json) as CaseInput;
    const today = jstDate(cfg.now());
    const tasks = db.prepare('SELECT * FROM review_tasks WHERE tenant_id = ? AND case_id = ? ORDER BY id').all(p.tenantId, caseId) as Array<{ id: string; item_id: string; due_date: string; status: string; approver_qualified: number | null }>;
    const items = base.items.map((it) => {
      const mine = tasks.filter((t) => t.item_id === it.itemId);
      if (mine.length === 0) return it;
      const own = mine.map((t) => ({ taskId: t.id, status: t.status, qualified: t.status === 'approved' ? t.approver_qualified === 1 : false, overdue: t.status === 'approved' ? false : t.due_date < today }));
      const review = (it.review ?? { tasks: [] }) as { tasks?: Array<Record<string, Json>> };
      const imported = (review.tasks ?? []).filter((x) => !own.some((o) => o.taskId === x.taskId));
      return { ...it, review: { tasks: [...imported, ...own] } } as typeof it;
    });
    const input = canonicalOrder({ ...base, case: { ...base.case, asOf: today }, items });
    return assertCaseInput(input);
  }

  function run(p: Principal, caseId: string) {
    return transaction(db, () => {
      const c = getCase(p.tenantId, caseId);
      const input = buildRunInput(p, caseId);
      const baseline = input.case.periodEnd;
      if (typeof baseline !== 'string') throw new HttpError(422, '対象期間の末日（periodEnd）が未確定のため、適用するルールの版を決められません', 'baseline_unknown');
      const row = selectPackage(packageRows(p.tenantId, c.package_id), baseline);
      if (!row) throw new HttpError(422, `${baseline} 時点で有効なルールパッケージの版がありません`, 'package_not_effective');
      const pkg = loadPackage(p.tenantId, row);
      const v = addInput(p, caseId, input);
      const result = runKernel(input, pkg);
      const id = nextId('runs');
      const text = canonicalize(result as unknown as Json);
      db.prepare('INSERT INTO runs (tenant_id, id, case_id, input_version, package_id, package_version, package_hash, kernel_version, result_json, result_hash, overall, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(p.tenantId, id, caseId, v.version, pkg.id, pkg.version, row.hash, KERNEL_VERSION, text, hashOf(result), result.overall, p.userId, nowIso());
      log(p, 'run.executed', `${caseId}#${id}`, { inputVersion: v.version, inputHash: v.hash, package: `${pkg.id}@${pkg.version}`, packageHash: row.hash, kernel: KERNEL_VERSION, resultHash: hashOf(result), overall: result.overall, channels: Object.fromEntries(Object.entries(result.channels).map(([k, a]) => [k, a.length])) });
      return { runId: id, overall: result.overall, resultHash: hashOf(result), channels: result.channels, inputVersion: v.version, package: `${pkg.id}@${pkg.version}` };
    });
  }
  const getRunRow = (p: Principal, runId: number): RunRow => need(db.prepare('SELECT * FROM runs WHERE tenant_id = ? AND id = ?').get(p.tenantId, runId) as RunRow | undefined, '実行結果');

  function getRun(p: Principal, runId: number, filter: { outcome?: string; ruleId?: string; scopeId?: string } = {}) {
    const r = getRunRow(p, runId);
    const result = JSON.parse(r.result_json) as EvalResult;
    const pkg = loadPackage(p.tenantId, need(packageRows(p.tenantId, r.package_id).find((x) => x.version === r.package_version), 'ルールパッケージ'));
    const findings = result.findings.filter((f) => (!filter.outcome || f.outcome === filter.outcome) && (!filter.ruleId || f.ruleId === filter.ruleId) && (!filter.scopeId || f.scopeId === filter.scopeId)).map((f) => ({ ...f, ...describeFinding(pkg, f) }));
    return { run: { id: r.id, caseId: r.case_id, inputVersion: r.input_version, package: `${r.package_id}@${r.package_version}`, packageHash: r.package_hash, kernelVersion: r.kernel_version, resultHash: r.result_hash, overall: r.overall, createdAt: r.created_at, frozenAt: r.frozen_at }, channels: result.channels, findings };
  }
  const latestRunId = (tenantId: string, caseId: string): number | null => (db.prepare('SELECT MAX(id) AS id FROM runs WHERE tenant_id = ? AND case_id = ?').get(tenantId, caseId) as { id: number | null }).id;

  // ---------------------------------------------------------------- 凍結・再実行（FR-15）
  function freeze(p: Principal, runId: number) {
    return transaction(db, () => {
      const r = getRunRow(p, runId);
      if (r.frozen_at) throw new HttpError(409, 'すでに凍結済みです', 'already_frozen');
      const input = JSON.parse((db.prepare('SELECT input_json FROM case_inputs WHERE tenant_id = ? AND case_id = ? AND version = ?').get(p.tenantId, r.case_id, r.input_version) as { input_json: string }).input_json) as Json;
      const pkgRow = need(packageRows(p.tenantId, r.package_id).find((x) => x.version === r.package_version), 'ルールパッケージ');
      const pkg = loadPackage(p.tenantId, pkgRow);
      const bundle = { v: 1, runId: r.id, caseId: r.case_id, kernelVersion: r.kernel_version, input, package: pkg as unknown as Json, result: JSON.parse(r.result_json) as Json, hashes: { input: hashOf(input), package: r.package_hash, result: r.result_hash } };
      if (bundle.hashes.input !== (db.prepare('SELECT input_hash FROM case_inputs WHERE tenant_id = ? AND case_id = ? AND version = ?').get(p.tenantId, r.case_id, r.input_version) as { input_hash: string }).input_hash) throw new HttpError(500, '入力のハッシュが一致しません（改ざんの疑い）', 'input_tampered');
      const bundleHash = hashOf(bundle as unknown as Json);
      db.prepare('INSERT INTO snapshots (tenant_id, run_id, bundle_json, bundle_hash, created_at) VALUES (?, ?, ?, ?, ?)').run(p.tenantId, runId, canonicalize(bundle as unknown as Json), bundleHash, nowIso());
      db.prepare('UPDATE runs SET frozen_at = ?, frozen_by = ? WHERE tenant_id = ? AND id = ?').run(nowIso(), p.userId, p.tenantId, runId);
      log(p, 'run.frozen', `${r.case_id}#${runId}`, { bundleHash });
      return { runId, bundleHash };
    });
  }

  /** 凍結時点の入力・ルール（または指定の別版）で再実行し、保存済みの結果と比較する。 */
  function rerun(p: Principal, runId: number, o: { packageVersion?: string } = {}) {
    return transaction(db, () => {
      const r = getRunRow(p, runId);
      const snap = db.prepare('SELECT bundle_json, bundle_hash FROM snapshots WHERE tenant_id = ? AND run_id = ?').get(p.tenantId, runId) as { bundle_json: string; bundle_hash: string } | undefined;
      if (!snap) throw new HttpError(409, '凍結されていない実行は再実行できません。先に凍結してください', 'not_frozen');
      const bundle = JSON.parse(snap.bundle_json) as { input: CaseInput; package: RulePackage; result: EvalResult; hashes: { result: string } };
      if (hashOf(bundle as unknown as Json) !== snap.bundle_hash) throw new HttpError(500, 'スナップショットのハッシュが一致しません（改ざんの疑い）', 'snapshot_tampered');
      let pkg = bundle.package; let version = r.package_version;
      if (o.packageVersion && o.packageVersion !== r.package_version) {
        const row = need(packageRows(p.tenantId, r.package_id).find((x) => x.version === o.packageVersion), 'ルールパッケージの版');
        pkg = loadPackage(p.tenantId, row); version = row.version;
      }
      const again = runKernel(bundle.input, pkg);
      const same = hashOf(again) === bundle.hashes.result;
      const diffs = same ? [] : diffJson(bundle.result, again).slice(0, 200);
      const id = nextId('reruns');
      db.prepare('INSERT INTO reruns (tenant_id, id, run_id, package_version, identical, diff_json, result_hash, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(p.tenantId, id, runId, version, same ? 1 : 0, canonicalize(diffs as unknown as Json), hashOf(again), p.userId, nowIso());
      log(p, 'run.rerun', `${r.case_id}#${runId}`, { rerunId: id, packageVersion: version, identical: same, resultHash: hashOf(again), overall: again.overall });
      return { rerunId: id, identical: same, packageVersion: version, storedHash: bundle.hashes.result, rerunHash: hashOf(again), overall: again.overall, previousOverall: bundle.result.overall, diffCount: diffs.length, diffs: diffs.slice(0, 50) };
    });
  }

  // ---------------------------------------------------------------- ゲート・例外・提出
  type ExRow = { id: number; run_id: number; result_hash: string; authority_user_id: number; reason: string; created_at: string; expires_at: string; revoked_at: string | null };
  const activeException = (tenantId: string, run: RunRow): ExRow | null => {
    const rows = db.prepare('SELECT * FROM gate_exceptions WHERE tenant_id = ? AND run_id = ? AND revoked_at IS NULL ORDER BY id DESC').all(tenantId, run.id) as ExRow[];
    const t = nowIso();
    return rows.find((x) => x.result_hash === run.result_hash && x.expires_at > t) ?? null;
  };
  function gate(p: Principal, runId: number) {
    const r = getRunRow(p, runId);
    const c = getCase(p.tenantId, r.case_id);
    const ex = activeException(p.tenantId, r);
    const latest = latestRunId(p.tenantId, r.case_id);
    return { runId, overall: r.overall, mode: c.gate_mode, exceptionActive: !!ex, decision: decideGate(r.overall as 'Passed' | 'Failed' | 'Hold', c.gate_mode, !!ex), latest: latest === r.id, exception: ex ? { id: ex.id, reason: ex.reason, expiresAt: ex.expires_at, authority: ex.authority_user_id } : null };
  }
  function createException(p: Principal, runId: number, o: { reason: string; expiresAt: string }) {
    return transaction(db, () => {
      const r = getRunRow(p, runId);
      const c = getCase(p.tenantId, r.case_id);
      if (r.overall === 'Passed') throw new HttpError(409, '全体結果が合格の実行に例外承認は不要です', 'exception_not_needed');
      if (c.gate_mode !== 'Hard') throw new HttpError(409, '例外承認は Hard ゲートの案件だけ対象です', 'exception_not_applicable');
      if (r.created_by === p.userId) throw new HttpError(403, '実行した本人は例外を承認できません', 'self_approval');
      const t = nowIso();
      const exp = new Date(o.expiresAt);
      if (Number.isNaN(exp.getTime()) || exp.toISOString() <= t) throw new HttpError(422, '有効期限は現在より後にしてください', 'invalid_expiry');
      if (exp.getTime() - cfg.now().getTime() > maxExceptionMs) throw new HttpError(422, `有効期限は最長 ${cfg.maxExceptionDays ?? 30} 日です`, 'expiry_too_long');
      const id = nextId('gate_exceptions');
      db.prepare('INSERT INTO gate_exceptions (tenant_id, id, run_id, result_hash, authority_user_id, reason, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(p.tenantId, id, runId, r.result_hash, p.userId, o.reason.trim(), t, exp.toISOString());
      log(p, 'exception.granted', `${r.case_id}#${runId}`, { exceptionId: id, reason: o.reason.trim(), expiresAt: exp.toISOString(), resultHash: r.result_hash, overall: r.overall });
      return { exceptionId: id, expiresAt: exp.toISOString() };
    });
  }
  function revokeException(p: Principal, exceptionId: number) {
    return transaction(db, () => {
      const e = need(db.prepare('SELECT * FROM gate_exceptions WHERE tenant_id = ? AND id = ?').get(p.tenantId, exceptionId) as ExRow | undefined, '例外承認');
      if (e.revoked_at) throw new HttpError(409, 'すでに取り消し済みです', 'already_revoked');
      db.prepare('UPDATE gate_exceptions SET revoked_at = ? WHERE tenant_id = ? AND id = ?').run(nowIso(), p.tenantId, exceptionId);
      log(p, 'exception.revoked', `exception#${exceptionId}`, { runId: e.run_id });
      return { exceptionId, revoked: true };
    });
  }
  function submit(p: Principal, runId: number, o: { confirm?: boolean }) {
    return transaction(db, () => {
      const r = getRunRow(p, runId);
      const g = gate(p, runId);
      if (!g.latest) throw new HttpError(409, 'これより新しい実行があります。最新の実行結果で提出してください', 'stale_run');
      // 入力（レビューの状況・日付）が実行後に変わっていないか: 今の入力で作り直したハッシュが実行時と同じであること
      const current = hashOf(buildRunInput(p, r.case_id));
      const used = (db.prepare('SELECT input_hash FROM case_inputs WHERE tenant_id = ? AND case_id = ? AND version = ?').get(p.tenantId, r.case_id, r.input_version) as { input_hash: string }).input_hash;
      if (current !== used) throw new HttpError(409, '実行後に入力（レビューの状況や基準日）が変わっています。再実行してください', 'stale_input');
      if (g.decision === 'Block') throw new HttpError(409, '提出は阻止されています（Hard ゲート）。必須の指摘を解消するか、権限者の例外承認を受けてください', 'gate_blocked', { overall: g.overall });
      if (g.decision === 'AllowWithConfirmation' && o.confirm !== true) throw new HttpError(409, '全体結果が合格でないため、確認記録（confirm: true）が必要です', 'confirmation_required', { overall: g.overall });
      const id = nextId('submissions');
      db.prepare('INSERT INTO submissions (tenant_id, id, run_id, decision, confirmed_by, exception_id, submitted_by, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(p.tenantId, id, runId, g.decision, g.decision === 'AllowWithConfirmation' ? p.userId : null, g.exception?.id ?? null, p.userId, nowIso());
      log(p, 'submission.accepted', `${r.case_id}#${runId}`, { submissionId: id, decision: g.decision, overall: g.overall, exceptionId: g.exception?.id ?? null });
      return { submissionId: id, decision: g.decision as GateDecision };
    });
  }

  // ---------------------------------------------------------------- 出力・履歴
  function report(p: Principal, runId: number) {
    const r = getRunRow(p, runId);
    const res = JSON.parse(r.result_json) as EvalResult;
    const g = gate(p, runId);
    const pkg = loadPackage(p.tenantId, need(packageRows(p.tenantId, r.package_id).find((x) => x.version === r.package_version), 'ルールパッケージ'));
    const subs = db.prepare('SELECT id, decision, submitted_by, at FROM submissions WHERE tenant_id = ? AND run_id = ? ORDER BY id').all(p.tenantId, runId);
    const exceptions = db.prepare('SELECT id, authority_user_id, reason, created_at, expires_at, revoked_at FROM gate_exceptions WHERE tenant_id = ? AND run_id = ? ORDER BY id').all(p.tenantId, runId);
    return { runId, caseId: r.case_id, overall: res.overall, gate: g, versions: { kernel: r.kernel_version, package: `${r.package_id}@${r.package_version}`, packageHash: r.package_hash, inputVersion: r.input_version, resultHash: r.result_hash }, frozenAt: r.frozen_at, channels: res.channels, findings: res.findings.map((f) => ({ ...f, ...describeFinding(pkg, f) })), submissions: subs, exceptions };
  }
  function eventLog(p: Principal, o: { afterSeq?: number; limit?: number } = {}) {
    const limit = Math.min(Math.max(o.limit ?? 100, 1), 500);
    const rows = db.prepare('SELECT seq, at, actor, type, subject, payload, hash FROM event_log WHERE tenant_id = ? AND seq > ? ORDER BY seq LIMIT ?').all(p.tenantId, o.afterSeq ?? 0, limit) as Array<{ seq: number; payload: string }>;
    return rows.map((r) => ({ ...r, payload: JSON.parse(r.payload) as unknown }));
  }
  const verifyLog = (p: Principal, anchor?: Anchor) => verifyChain(db, p.tenantId, { anchor });
  const anchor = (p: Principal): Anchor | null => { const v = verifyChain(db, p.tenantId); return v.ok ? v.head : null; };

  return { registerReference, registerPackage, createCase, replaceInput, createReview, answerReview, approveReview, run, getRun, freeze, rerun, gate, createException, revokeException, submit, report, eventLog, verifyLog, anchor, listPackages: (p: Principal) => (db.prepare('SELECT id, version, effective_from, hash, change_class, created_at FROM rule_packages WHERE tenant_id = ? ORDER BY id, effective_from').all(p.tenantId)), getCase: (p: Principal, id: string) => getCase(p.tenantId, id), latestRunId: (p: Principal, id: string) => latestRunId(p.tenantId, id) };
}

function countTags(x: Json): { pending: number; missing: number } {
  const c = { pending: 0, missing: 0 };
  const walk = (v: Json) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v !== null && typeof v === 'object') {
      const s = (v as { $state?: unknown }).$state;
      if (s === 'pending') c.pending++; else if (s === 'missing') c.missing++; else Object.values(v).forEach(walk);
    }
  };
  walk(x);
  return c;
}
export type Service = ReturnType<typeof createService>;
