import { evaluate, exprToText, isTag, KernelError, type Expr, type Json, type Scope } from '../lib/ruleExpr';

/**
 * 判定カーネル本体: ルールパッケージ × 正規化済み入力 → 個別結果。純関数。
 * 時刻・乱数・外部通信を持たない。基準日・参照表・マスタ照合結果・期限超過は「入力」として渡される（RFP 2章「決定論の境界」）。
 */
export const KERNEL_VERSION = '0.1.0';

export type Severity = 'required' | 'advisory';
export type Outcome = 'Pass' | 'Fail' | 'NeedsHuman' | 'InputPending' | 'NotApplicable';
export type Branch = { id: string; when: Expr; outcome: 'Fail' | 'NeedsHuman' | 'Pass'; message: string };
export type Rule = {
  id: string; title: string; severity: Severity; scope: 'case' | 'item';
  /** false なら「ルールから導出される適用外」。unknown なら適用外にせず入力未確定。 */
  applies?: Expr;
  /** 承認済みの対象外指定を受け付けるルールか（既定 false＝受け付けない）。 */
  excludable?: boolean;
  /** 上から順に評価し、最初に true になった分岐で決まる。どれも true にならなければ Pass。unknown に当たったら入力未確定。 */
  decide: Branch[];
  remediation: string;
};
export type RulePackage = { id: string; version: string; effectiveFrom: string; params: Record<string, Json>; rules: Rule[] };

/**
 * 個別結果。題名・メッセージ・修正案内・ルール文は持たない（ルールパッケージはハッシュで固定された版から引けるので、
 * 結果に毎回埋め込むと借入先 5,000 件で 23MB になる）。表示時に describeFinding で補う。
 */
export type Finding = {
  ruleId: string; scopeKind: 'case' | 'item'; scopeId: string;
  severity: Severity; outcome: Outcome; reasonCode: string;
  pending: string[]; reads: string[]; evidenceRefs: string[];
};
const SYSTEM_MESSAGES: Record<string, string> = {
  all_clear: '充足', derived_not_applicable: 'ルールの適用条件に該当しないため適用外', approved_exclusion: '承認済みの対象外',
  applicability_unknown: '適用可否を判断する入力が未確定のため、適用外にしません', exclusion_approval_unknown: '対象外の承認状況が未確定のため、適用外にしません',
};
/** 結果に、ルールの題名・メッセージ・修正案内・判定ルールの文を補う（人が読む画面・レポート用）。 */
export function describeFinding(pkg: RulePackage, f: Finding): { title: string; message: string; remediation: string; ruleText: string[] } {
  const rule = pkg.rules.find((r) => r.id === f.ruleId);
  if (!rule) return { title: f.ruleId, message: f.reasonCode, remediation: '', ruleText: [] };
  const branch = rule.decide.find((b) => b.id === f.reasonCode);
  const message = branch?.message ?? (f.reasonCode.startsWith('pending_at_') ? '判定に必要な入力が未確定または欠損しています' : SYSTEM_MESSAGES[f.reasonCode] ?? f.reasonCode);
  return { title: rule.title, message, remediation: rule.remediation, ruleText: rule.decide.map((b) => `${b.id}: ${exprToText(b.when)} → ${b.outcome}`) };
}
export type Channels = { requiredErrors: string[]; warnings: string[]; humanChecks: string[]; pendingInputs: string[] };
export type Overall = 'Passed' | 'Failed' | 'Hold';
export type EvalResult = { kernelVersion: string; packageId: string; packageVersion: string; findings: Finding[]; channels: Channels; overall: Overall };

/** 入力の形（正規化後）。値は確定値、または {$state:'pending'|'missing'}。 */
export type CaseInput = {
  schemaVersion: 0; caseId: string;
  case: Record<string, Json>;
  items: Array<Record<string, Json> & { itemId: string }>;
  ref: Record<string, Json>;
};

export const findingKey = (f: Pick<Finding, 'ruleId' | 'scopeId'>): string => `${f.ruleId}@${f.scopeId}`;
/** UTF-16 コード単位の順（localeCompare は環境差が出るので使わない）。 */
const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function runKernel(input: CaseInput, pkg: RulePackage): EvalResult {
  const findings: Finding[] = [];
  const ids = new Set<string>();
  for (const it of input.items) { if (ids.has(it.itemId)) throw new KernelError(`duplicate itemId ${it.itemId}`, 'duplicate_item'); ids.add(it.itemId); }
  for (const rule of pkg.rules) {
    const scopes = rule.scope === 'case' ? [{ id: 'case', item: null as Json }] : input.items.map((it) => ({ id: it.itemId, item: it as Json }));
    for (const sc of scopes) findings.push(evalRule(rule, sc.id, sc.item, input, pkg));
  }
  findings.sort((a, b) => byCodeUnit(a.ruleId, b.ruleId) || byCodeUnit(a.scopeId, b.scopeId));
  return { kernelVersion: KERNEL_VERSION, packageId: pkg.id, packageVersion: pkg.version, findings, channels: toChannels(findings), overall: aggregate(findings) };
}

function evalRule(rule: Rule, scopeId: string, item: Json, input: CaseInput, pkg: RulePackage): Finding {
  const scope: Scope = { roots: { case: input.case, items: input.items as Json, item: item ?? null, ref: input.ref, param: pkg.params }, vars: {}, reads: new Set() };
  const base = { ruleId: rule.id, scopeKind: rule.scope, scopeId, severity: rule.severity };
  const done = (outcome: Outcome, reasonCode: string, pending: string[] = []): Finding => {
    const reads = [...scope.reads].filter((p) => !p.startsWith('~')).sort(byCodeUnit); // '~' は式の途中で作られた配列（入力のパスではない）
    return { ...base, outcome, reasonCode, pending: [...new Set(pending)].sort(byCodeUnit), reads, evidenceRefs: evidenceOf(reads, item) };
  };

  // 1) 対象外指定（承認済みのものだけが適用外になる。未承認・未許容は無視して通常どおり評価）
  const ex = item && typeof item === 'object' && !Array.isArray(item) ? exclusionFor(item as Record<string, Json>, rule.id) : null;
  if (ex) {
    if (!rule.excludable) { /* 未許容: 評価を続ける（AC-05）。理由は結果の message に残さず、ルール側が excludable を許可するまで効果なし */ }
    else if (isTag(ex.approval)) return done('InputPending', 'exclusion_approval_unknown', [`item.exclusions.${rule.id}.approval:${ex.approval.$state}`]);
    else if (ex.approval !== null && typeof ex.approval === 'object' && !Array.isArray(ex.approval) && ex.approval.status === 'approved' && typeof ex.approval.approvedBy === 'string' && ex.approval.approvedBy !== '' && typeof ex.approval.approvalRef === 'string' && ex.approval.approvalRef !== '') {
      return done('NotApplicable', 'approved_exclusion');
    }
    // それ以外（申請のみ・却下・承認者や承認根拠が欠けている）は適用外にしない
  }

  // 2) ルールから導出される適用外
  if (rule.applies) {
    const a = evaluate(rule.applies, scope);
    if (!a.known) return done('InputPending', 'applicability_unknown', a.pending);
    if (typeof a.v !== 'boolean') throw new KernelError(`applies of ${rule.id} must be boolean`, 'type_error');
    if (!a.v) return done('NotApplicable', 'derived_not_applicable');
  }

  // 3) 決定リスト
  for (const b of rule.decide) {
    const r = evaluate(b.when, scope);
    if (!r.known) return done('InputPending', `pending_at_${b.id}`, r.pending);
    if (typeof r.v !== 'boolean') throw new KernelError(`branch ${b.id} must be boolean`, 'type_error');
    if (r.v) return done(b.outcome, b.id);
  }
  return done('Pass', 'all_clear');
}

/** 対象外指定の取り出し。item.exclusions は { [ruleId | '*']: { approval } } 。ルール個別の指定を優先する。 */
function exclusionFor(item: Record<string, Json>, ruleId: string): { approval: Json } | null {
  const ex = item.exclusions;
  if (ex === null || typeof ex !== 'object' || Array.isArray(ex) || isTag(ex)) return null;
  const e = (ex as Record<string, Json>)[ruleId] ?? (ex as Record<string, Json>)['*'];
  if (e === undefined || e === null || typeof e !== 'object' || Array.isArray(e)) return null;
  return { approval: ((e as Record<string, Json>).approval ?? { $state: 'missing' }) as Json };
}

/** 読んだ入力パスから、証拠参照 ID（refId）を集める。 */
function evidenceOf(reads: string[], item: Json): string[] {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
  const evs = (item as Record<string, Json>).evidences;
  if (!Array.isArray(evs)) return [];
  const out = new Set<string>();
  for (const r of reads) {
    const m = /^item\.evidences\[(\d+)\]/.exec(r);
    const ev = m ? evs[Number(m[1])] : undefined;
    if (ev && typeof ev === 'object' && !Array.isArray(ev) && typeof (ev as Record<string, Json>).refId === 'string') out.add((ev as Record<string, Json>).refId as string);
  }
  return [...out].sort(byCodeUnit);
}

/** 仕様 3.1 の写像。個別結果は 5 状態が排他、四系統は Pass/NotApplicable を出力しない。 */
export function toChannels(findings: Finding[]): Channels {
  const ch: Channels = { requiredErrors: [], warnings: [], humanChecks: [], pendingInputs: [] };
  for (const f of findings) {
    const k = findingKey(f);
    if (f.outcome === 'Fail') (f.severity === 'required' ? ch.requiredErrors : ch.warnings).push(k);
    else if (f.outcome === 'NeedsHuman') ch.humanChecks.push(k);
    else if (f.outcome === 'InputPending') ch.pendingInputs.push(k);
  }
  return ch;
}

/** 仕様 3.1: ①必須の不充足があれば不合格 ②なければ、必須の人の確認要／入力未確定があれば保留 ③それ以外は合格。助言は全体結果に影響しない。 */
export function aggregate(findings: Pick<Finding, 'severity' | 'outcome'>[]): Overall {
  const req = findings.filter((f) => f.severity === 'required');
  if (req.some((f) => f.outcome === 'Fail')) return 'Failed';
  if (req.some((f) => f.outcome === 'NeedsHuman' || f.outcome === 'InputPending')) return 'Hold';
  return 'Passed';
}

export type GateMode = 'Soft' | 'Hard';
export type GateDecision = 'Allow' | 'AllowWithConfirmation' | 'Block' | 'ExceptionApproved';
/**
 * 仕様 3.2 の決定表。全体結果・個別結果・四系統は変更しない（引数に取るだけで返さない）。
 * exceptionActive は「権限者の例外承認が、理由・日時・有効期限つきで存在し、基準日時点で有効」かどうか（有効期限の判定は呼び出し側＝ワークフロー層）。
 * 表にない組合せ（Soft ＋ 例外）は、例外は Hard のブロック解除専用として「確認付き許可」にする。
 */
export function decideGate(overall: Overall, mode: GateMode, exceptionActive: boolean): GateDecision {
  if (overall === 'Passed') return 'Allow';
  if (mode === 'Soft') return 'AllowWithConfirmation';
  return exceptionActive ? 'ExceptionApproved' : 'Block';
}
