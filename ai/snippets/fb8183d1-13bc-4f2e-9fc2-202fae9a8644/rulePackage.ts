import { createHmac, timingSafeEqual } from 'node:crypto';
import { canonicalize, hashOf } from './canonicalJson';
import type { Expr } from './ruleExpr';

/**
 * ルールパッケージ（版つきのルール一式）の検証（lint）・署名・互換性判定・適用開始日による選択。
 * ルールを「コードに埋め込まず、データとして版管理する」案件向け。型は最小限（RuleLike）なので、案件側の Rule 型を渡せる。
 */
export type RuleLike = {
  id: string; title: string; severity: 'required' | 'advisory'; scope: 'case' | 'item'; applies?: Expr; excludable?: boolean;
  decide: Array<{ id: string; when: Expr; outcome: string; message: string }>; remediation: string;
};
export type PackageLike = { id: string; version: string; effectiveFrom: string; params: Record<string, unknown>; rules: RuleLike[] };
type Rule = RuleLike; type RulePackage = PackageLike;
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ARITY: Record<string, [number, number]> = { and: [1, 99], or: [1, 99], not: [1, 1], eq: [2, 2], ne: [2, 2], lt: [2, 2], le: [2, 2], gt: [2, 2], ge: [2, 2], in: [2, 2], add: [1, 99], sub: [2, 2], abs: [1, 1], len: [1, 1], get: [2, 2], hasKey: [2, 2] };
const ROOTS_CASE = new Set(['case', 'items', 'ref', 'param']);
const ROOTS_ITEM = new Set(['case', 'item', 'ref', 'param']);

export type LintIssue = { ruleId: string; message: string };
export function lintPackage(pkg: RulePackage): LintIssue[] {
  const out: LintIssue[] = [];
  if (!SEMVER.test(pkg.version)) out.push({ ruleId: '-', message: `version が semver ではありません: ${pkg.version}` });
  if (!DATE.test(pkg.effectiveFrom)) out.push({ ruleId: '-', message: 'effectiveFrom が YYYY-MM-DD ではありません' });
  const ids = new Set<string>();
  for (const r of pkg.rules) {
    if (ids.has(r.id)) out.push({ ruleId: r.id, message: 'ルールIDが重複しています' });
    ids.add(r.id);
    const roots = r.scope === 'case' ? ROOTS_CASE : ROOTS_ITEM;
    const check = (e: Expr, vars: Set<string>, where: string) => {
      const bad = (m: string) => out.push({ ruleId: r.id, message: `${where}: ${m}` });
      if ('lit' in e) return;
      if ('ref' in e) {
        const head = e.ref.replace(/^\$/, '').split(/(?=[.[])/)[0]?.replace(/^\./, '') ?? '';
        if (e.ref.startsWith('$')) { if (!vars.has(head)) bad(`未束縛の変数 ${e.ref}`); }
        else if (!roots.has(head)) bad(`${r.scope} スコープでは ${head} を参照できません`);
        return;
      }
      if (e.op === 'any' || e.op === 'all' || e.op === 'count' || e.op === 'sum') {
        check(e.over, vars, where);
        const inner = new Set(vars).add(e.as);
        check(e.op === 'sum' ? e.value : e.where, inner, where);
        if (e.op === 'sum' && e.where) check(e.where, inner, where);
        return;
      }
      const ar = ARITY[e.op];
      if (!ar) { bad(`未知の演算 ${e.op}`); return; }
      if (e.args.length < ar[0] || e.args.length > ar[1]) bad(`${e.op} の引数の数が不正です (${e.args.length})`);
      for (const a of e.args) check(a, vars, where);
    };
    if (r.applies) check(r.applies, new Set(), 'applies');
    if (r.decide.length === 0) out.push({ ruleId: r.id, message: 'decide が空です' });
    const bids = new Set<string>();
    for (const b of r.decide) {
      if (bids.has(b.id)) out.push({ ruleId: r.id, message: `分岐ID ${b.id} が重複しています` });
      bids.add(b.id);
      check(b.when, new Set(), `decide.${b.id}`);
    }
    if (r.scope === 'case' && r.excludable) out.push({ ruleId: r.id, message: 'case スコープのルールは対象外にできません' });
  }
  return out;
}

export const packageHash = (pkg: RulePackage): string => hashOf(pkg);
export const signPackage = (key: string, hash: string): string => {
  if (key.length < 32) throw new RangeError('signing key is too short');
  return `hmac-sha256:${createHmac('sha256', key).update(hash).digest('hex')}`;
};
export function verifySignature(key: string, hash: string, signature: string): boolean {
  const a = Buffer.from(signPackage(key, hash)); const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type ChangeClass = 'initial' | 'cosmetic' | 'semantic';
export type PackageDiff = { changeClass: ChangeClass; added: string[]; removed: string[]; semantic: string[]; cosmetic: string[]; paramsChanged: boolean };
/** 意味が変わるもの（適用条件・判定・重要度・対象外可否・パラメータ・ルールの増減）と、表示だけのもの（題名・修正案内）を分ける。 */
export function diffPackages(prev: RulePackage | null, next: RulePackage): PackageDiff {
  if (!prev) return { changeClass: 'initial', added: next.rules.map((r) => r.id).sort(), removed: [], semantic: [], cosmetic: [], paramsChanged: false };
  const pm = new Map(prev.rules.map((r) => [r.id, r])); const nm = new Map(next.rules.map((r) => [r.id, r]));
  const added = [...nm.keys()].filter((k) => !pm.has(k)).sort();
  const removed = [...pm.keys()].filter((k) => !nm.has(k)).sort();
  const core = (r: Rule) => canonicalize({ s: r.severity, sc: r.scope, a: r.applies ?? null, e: r.excludable ?? false, d: r.decide });
  const semantic: string[] = []; const cosmetic: string[] = [];
  for (const [id, r] of nm) {
    const p = pm.get(id); if (!p) continue;
    if (core(p) !== core(r)) semantic.push(id);
    else if (p.title !== r.title || p.remediation !== r.remediation) cosmetic.push(id);
  }
  const paramsChanged = canonicalize(prev.params as never) !== canonicalize(next.params as never);
  const isSemantic = added.length > 0 || removed.length > 0 || semantic.length > 0 || paramsChanged;
  return { changeClass: isSemantic ? 'semantic' : 'cosmetic', added, removed, semantic: semantic.sort(), cosmetic: cosmetic.sort(), paramsChanged };
}

const parseV = (v: string) => v.split('.').map(Number) as [number, number, number];
const cmpV = (a: string, b: string) => { const x = parseV(a), y = parseV(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
export { cmpV as compareVersions };

/** 登録時の互換性ルール。意味変更は minor 以上の増分かつ、適用開始日が直前の版より後。 */
export function checkCompatibility(prev: { pkg: RulePackage } | null, next: RulePackage): { ok: true; diff: PackageDiff } | { ok: false; diff: PackageDiff; reason: string } {
  const diff = diffPackages(prev?.pkg ?? null, next);
  if (!prev) return { ok: true, diff };
  if (cmpV(next.version, prev.pkg.version) <= 0) return { ok: false, diff, reason: 'version は直前の版より大きくしてください' };
  if (diff.changeClass === 'semantic') {
    const [pa, pb] = parseV(prev.pkg.version); const [na, nb] = parseV(next.version);
    if (na === pa && nb === pb) return { ok: false, diff, reason: '意味の変更は patch ではなく minor 以上の版上げが必要です' };
    if (next.effectiveFrom <= prev.pkg.effectiveFrom) return { ok: false, diff, reason: '意味の変更は、直前の版より後の適用開始日にしてください（過去の結果の解釈が変わるため）' };
  }
  return { ok: true, diff };
}

/** 基準日に有効な版を選ぶ: effectiveFrom <= 基準日 の中で最大の版。 */
export function selectPackage<T extends { version: string; effective_from: string }>(rows: T[], baseline: string): T | null {
  const ok = rows.filter((r) => r.effective_from <= baseline);
  return ok.length === 0 ? null : ok.reduce((a, b) => (cmpV(b.version, a.version) > 0 ? b : a));
}

/** 外部から来た JSON が RulePackage の形か（lint は形が正しい前提なので、先にこちらを通す）。 */
export function packageShapeIssues(x: unknown): LintIssue[] {
  const out: LintIssue[] = [];
  const bad = (ruleId: string, message: string): void => { out.push({ ruleId, message }); };
  const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const expr = (e: unknown, id: string, where: string, depth: number): void => {
    if (depth > 40) return bad(id, `${where}: 式が深すぎます`);
    if (!obj(e)) return bad(id, `${where}: 式がオブジェクトではありません`);
    if ('lit' in e) { try { canonicalize(e.lit as never); } catch { bad(id, `${where}: lit が JSON ではありません`); } return; }
    if ('ref' in e) { if (typeof e.ref !== 'string' || !/^\$?[A-Za-z_][\w]*([.[][\w\]]*)*$/.test(e.ref)) bad(id, `${where}: ref の形式が不正です`); return; }
    if (typeof e.op !== 'string') return bad(id, `${where}: op がありません`);
    if (['any', 'all', 'count', 'sum'].includes(e.op)) {
      if (typeof e.as !== 'string' || !/^[a-z]\w*$/.test(e.as)) bad(id, `${where}: as が不正です`);
      expr(e.over, id, where, depth + 1);
      if (e.op === 'sum') { expr(e.value, id, where, depth + 1); if (e.where !== undefined) expr(e.where, id, where, depth + 1); } else expr(e.where, id, where, depth + 1);
      return;
    }
    if (!Array.isArray(e.args)) return bad(id, `${where}: args がありません`);
    for (const a of e.args) expr(a, id, where, depth + 1);
  };
  if (!obj(x)) return [{ ruleId: '-', message: 'パッケージがオブジェクトではありません' }];
  if (typeof x.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(x.id)) bad('-', 'id は英小文字・数字・ハイフンで指定してください');
  if (typeof x.version !== 'string') bad('-', 'version がありません');
  if (typeof x.effectiveFrom !== 'string') bad('-', 'effectiveFrom がありません');
  if (!obj(x.params)) bad('-', 'params がありません');
  else { try { canonicalize(x.params as never); } catch { bad('-', 'params が JSON ではありません'); } }
  if (!Array.isArray(x.rules) || x.rules.length === 0) { bad('-', 'rules が空です'); return out; }
  if (x.rules.length > 500) bad('-', 'ルールが多すぎます（500 件まで）');
  for (const r of x.rules) {
    if (!obj(r) || typeof r.id !== 'string') { bad('-', 'ルールに id がありません'); continue; }
    const id = r.id;
    if (!/^[A-Z][A-Z0-9]*-\d+$/.test(id)) bad(id, 'ルールIDは BL-001 のような形式にしてください');
    if (typeof r.title !== 'string' || typeof r.remediation !== 'string') bad(id, 'title / remediation が必要です');
    if (r.severity !== 'required' && r.severity !== 'advisory') bad(id, 'severity は required / advisory');
    if (r.scope !== 'case' && r.scope !== 'item') bad(id, 'scope は case / item');
    if (r.applies !== undefined) expr(r.applies, id, 'applies', 0);
    if (!Array.isArray(r.decide)) { bad(id, 'decide がありません'); continue; }
    for (const b of r.decide) {
      if (!obj(b) || typeof b.id !== 'string' || typeof b.message !== 'string' || !['Fail', 'NeedsHuman', 'Pass'].includes(b.outcome as string)) { bad(id, '分岐の id / message / outcome が不正です'); continue; }
      expr(b.when, id, `decide.${b.id}`, 0);
    }
  }
  return out;
}
