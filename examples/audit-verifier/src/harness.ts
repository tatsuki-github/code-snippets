import { runKernel, type CaseInput, type Outcome, type Overall, type RulePackage } from './kernel/kernel';
import { canonicalize, diffJson, type JsonDiff } from './lib/canonicalJson';
import { validateCaseInput } from './schema';

/**
 * 評価セット（AC-01 / AC-10）と差分比較のテストハーネス（FR-20）。
 * 評価セットは「基準となる正常な案件 base」に、小さな JSON Patch（add / replace / remove）で不備を仕込んだケースの一覧。
 * 期待結果は人が書く（実装の出力をそのまま保存した“スナップショット”にしない）。
 */
export type PatchOp = { op: 'add' | 'replace' | 'remove'; path: string; value?: unknown };
export type GoldenCase = { name: string; kind: 'defect' | 'clean'; patch: PatchOp[]; expect: { overall: Overall; outcomes: Record<string, Outcome> } };
export type GoldenSet = { base: CaseInput; cases: GoldenCase[] };

export function applyPatch(doc: unknown, patch: PatchOp[]): unknown {
  const root = structuredClone(doc) as Record<string, unknown>;
  for (const p of patch) {
    const parts = p.path.split('/').slice(1).map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
    const last = parts.pop();
    let cur: unknown = root;
    for (const k of parts) { cur = (cur as Record<string, unknown>)[k]; if (cur === undefined || cur === null) throw new Error(`patch path not found: ${p.path}`); }
    const parent = cur as Record<string, unknown> & unknown[];
    if (last === undefined) throw new Error('empty patch path');
    if (p.op === 'remove') { if (Array.isArray(parent)) parent.splice(Number(last), 1); else delete parent[last]; }
    else if (Array.isArray(parent) && p.op === 'add') parent.splice(last === '-' ? parent.length : Number(last), 0, p.value);
    else parent[last] = p.value;
  }
  return root;
}

export type CaseReport = { name: string; kind: 'defect' | 'clean'; ok: boolean; problems: string[] };
export type EvalReport = { cases: CaseReport[]; defects: { total: number; detected: number }; clean: { total: number; falsePositives: number }; mismatches: number };

/** 期待どおりか。期待に書いた個別結果は一致必須。書いていない個別結果は「不備を検出していない（Pass/NotApplicable/他ケースの副作用）」ことまでは縛らない。 */
export function evaluateGolden(set: GoldenSet, pkg: RulePackage): EvalReport {
  const cases: CaseReport[] = [];
  for (const c of set.cases) {
    const problems: string[] = [];
    const input = applyPatch(set.base, c.patch) as CaseInput;
    const issues = validateCaseInput(input);
    if (issues.length) { cases.push({ name: c.name, kind: c.kind, ok: false, problems: issues.map((i) => `schema: ${i.path} ${i.message}`) }); continue; }
    const r = runKernel(input, pkg);
    if (r.overall !== c.expect.overall) problems.push(`overall: 期待 ${c.expect.overall} / 実際 ${r.overall}`);
    const actual = new Map(r.findings.map((f) => [`${f.ruleId}@${f.scopeId}`, f.outcome]));
    for (const [k, want] of Object.entries(c.expect.outcomes)) if (actual.get(k) !== want) problems.push(`${k}: 期待 ${want} / 実際 ${actual.get(k) ?? '(なし)'}`);
    if (c.kind === 'clean') for (const f of r.findings) if (f.outcome !== 'Pass' && f.outcome !== 'NotApplicable') problems.push(`誤検知 ${f.ruleId}@${f.scopeId}=${f.outcome}`);
    cases.push({ name: c.name, kind: c.kind, ok: problems.length === 0, problems });
  }
  const defects = cases.filter((c) => c.kind === 'defect'); const clean = cases.filter((c) => c.kind === 'clean');
  return { cases, defects: { total: defects.length, detected: defects.filter((c) => c.ok).length }, clean: { total: clean.length, falsePositives: clean.filter((c) => !c.ok).length }, mismatches: cases.filter((c) => !c.ok).length };
}

/** 2 つの結果（または入力）の差分。AC-10 の「期待との差分ゼロ」確認や、ルール版違いの比較に使う。 */
export const compareResults = (a: unknown, b: unknown): { identical: boolean; diffs: JsonDiff[] } => ({ identical: canonicalize(a as never) === canonicalize(b as never), diffs: diffJson(a, b).slice(0, 200) });
