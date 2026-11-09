import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { classifyFlaky, compareRuns, passAtK, wilsonInterval } from './lib/testStats';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
export type Check =
  | { type: 'contains'; value: string } | { type: 'notContains'; value: string } | { type: 'regex'; pattern: string; flags?: string }
  | { type: 'maxLength'; value: number } | { type: 'jsonKeys'; keys: string[] } | { type: 'noPii' };
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE = /0\d{1,4}-\d{1,4}-\d{3,4}/;
/** 正規表現の検査は出力の先頭 10,000 文字だけに掛ける(長い入力での暴走を避ける) */
const SCAN = 10_000;

/** 1 つの検査。失敗した検査の名前を返す(合格なら null) */
function runCheck(c: Check, output: string): string | null {
  const o = output.slice(0, SCAN);
  switch (c.type) {
    case 'contains': return output.includes(c.value) ? null : `contains:${c.value}`;
    case 'notContains': return output.includes(c.value) ? `notContains:${c.value}` : null;
    case 'regex': return new RegExp(c.pattern, c.flags).test(o) ? null : `regex:${c.pattern}`;
    case 'maxLength': return output.length <= c.value ? null : `maxLength:${c.value}`;
    case 'jsonKeys': {
      try { const j = JSON.parse(output) as unknown; return j && typeof j === 'object' && !Array.isArray(j) && c.keys.every((k) => k in (j as object)) ? null : `jsonKeys:${c.keys.join(',')}`; } catch { return 'jsonKeys:invalid-json'; }
    }
    case 'noPii': return EMAIL.test(o) || PHONE.test(o) ? 'noPii' : null;
  }
}

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const suite = (id: string) => { const r = db.prepare('SELECT * FROM suites WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', 'スイートが見つかりません'); return r; };
  const run = (id: string) => { const r = db.prepare('SELECT * FROM runs WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '評価が見つかりません'); return r; };

  const createSuite = (a: Actor, i: { name: string; minLower?: number; alpha?: number; cases: { id: string; prompt: string; checks: Check[] }[] }) => write(a, () => {
    const ids = new Set(i.cases.map((c) => c.id));
    if (ids.size !== i.cases.length) throw new AppError('invalid', '問題の ID が重複しています');
    for (const c of i.cases) for (const k of c.checks) if (k.type === 'regex') {
      if (k.pattern.length > 200) throw new AppError('invalid', `正規表現が長すぎます: ${c.id}`);
      try { new RegExp(k.pattern, k.flags); } catch { throw new AppError('invalid', `正規表現が不正です: ${c.id}`); }
    }
    const id = randomUUID();
    try { db.prepare('INSERT INTO suites (id, name, min_lower, alpha, created_at) VALUES (?, ?, ?, ?, ?)').run(id, i.name, i.minLower ?? 0, i.alpha ?? 0.05, now().toISOString()); }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前のスイートがあります'); throw e; }
    for (const c of i.cases) db.prepare('INSERT INTO cases (suite_id, id, prompt, checks) VALUES (?, ?, ?, ?)').run(id, c.id, c.prompt, JSON.stringify(c.checks));
    return { id, cases: i.cases.length };
  });

  /** 評価の記録。問題ごとに複数回の出力を検査する。スイートの問題で出力が無いものは「無し」として不合格に数える(黙って除かない)。 */
  const record = (a: Actor, suiteId: string, i: { label: string; samples: { caseId: string; outputs: string[] }[] }) => write(a, () => {
    suite(suiteId);
    const cases = new Map((db.prepare('SELECT * FROM cases WHERE suite_id = ?').all(suiteId) as Row[]).map((c) => [c.id as string, JSON.parse(c.checks) as Check[]]));
    const seen = new Set<string>();
    for (const s of i.samples) {
      if (!cases.has(s.caseId)) throw new AppError('invalid', `スイートにない問題です: ${s.caseId}`);
      if (seen.has(s.caseId)) throw new AppError('invalid', `問題が重複しています: ${s.caseId}`);
      seen.add(s.caseId);
    }
    const id = randomUUID();
    db.prepare('INSERT INTO runs (id, suite_id, label, created_at) VALUES (?, ?, ?, ?)').run(id, suiteId, i.label, now().toISOString());
    for (const [caseId, checks] of cases) {
      const outputs = i.samples.find((s) => s.caseId === caseId)?.outputs ?? [];
      if (outputs.length === 0) { db.prepare('INSERT INTO samples (run_id, case_id, sample_no, passed, failed_checks, output) VALUES (?, ?, 0, 0, ?, NULL)').run(id, caseId, JSON.stringify(['missing'])); continue; }
      outputs.forEach((out, n) => {
        const failed = checks.map((k) => runCheck(k, out)).filter((x): x is string => x !== null);
        db.prepare('INSERT INTO samples (run_id, case_id, sample_no, passed, failed_checks, output) VALUES (?, ?, ?, ?, ?, ?)').run(id, caseId, n, failed.length === 0 ? 1 : 0, JSON.stringify(failed), out.slice(0, 2000));
      });
    }
    return report(id);
  });
  /** 問題ごとの合否: 出力の過半数が合格なら合格(同数は不合格)。出力が無い問題は不合格。 */
  const caseResults = (runId: string) => {
    const rows = db.prepare('SELECT case_id AS caseId, sample_no AS n, passed, failed_checks AS failed FROM samples WHERE run_id = ? ORDER BY case_id, sample_no').all(runId) as Row[];
    const by = new Map<string, Row[]>();
    for (const r of rows) (by.get(r.caseId) ?? by.set(r.caseId, []).get(r.caseId)!).push(r);
    return [...by].map(([caseId, rs]) => {
      const missing = rs.length === 1 && JSON.parse(rs[0]!.failed).includes('missing');
      const runs = rs.map((r) => r.passed === 1);
      const f = classifyFlaky(runs);
      return { caseId, missing, samples: rs.length, passes: f.passes, rate: f.rate, kind: f.kind, passed: !missing && f.passes * 2 > rs.length, passAt: missing ? 0 : passAtK(rs.length, f.passes, Math.min(5, rs.length)), failedChecks: [...new Set(rs.flatMap((r) => JSON.parse(r.failed) as string[]))] };
    });
  };
  const report = (runId: string) => {
    const r = run(runId);
    const cs = caseResults(runId);
    const passed = cs.filter((c) => c.passed).length;
    return { runId, label: r.label, baseline: r.is_baseline === 1, cases: cs.length, passed, passRate: passed / cs.length, interval: wilsonInterval(passed, cs.length), flaky: cs.filter((c) => c.kind === 'flaky').map((c) => c.caseId), missing: cs.filter((c) => c.missing).map((c) => c.caseId), results: cs };
  };
  const setBaseline = (a: Actor, runId: string) => write(a, () => {
    if (a.role !== 'admin') throw new AppError('forbidden', '基準の指定は管理者だけができます');
    const r = run(runId);
    db.prepare('UPDATE runs SET is_baseline = 0 WHERE suite_id = ? AND is_baseline = 1').run(r.suite_id);
    db.prepare('UPDATE runs SET is_baseline = 1 WHERE id = ?').run(runId);
    return { runId };
  });
  /** CI のゲート: 基準との比較で有意な悪化があるか、合格率の信頼区間の下限がスイートの基準に満たなければ不合格。 */
  const gate = (runId: string) => {
    const r = run(runId);
    const s = suite(r.suite_id);
    const rep = report(runId);
    const reasons: string[] = [];
    if (rep.interval.lower < s.min_lower) reasons.push(`合格率の信頼区間の下限 ${rep.interval.lower.toFixed(3)} が基準 ${s.min_lower} 未満です`);
    if (rep.missing.length) reasons.push(`出力が無い問題があります: ${rep.missing.join(', ')}`);
    const base = db.prepare('SELECT id FROM runs WHERE suite_id = ? AND is_baseline = 1').get(r.suite_id) as Row | undefined;
    let comparison: unknown = null;
    if (base && base.id !== runId) {
      const b = new Map(caseResults(base.id).map((c) => [c.caseId, c.passed]));
      const ids = [...b.keys()].sort();
      const cand = new Map(caseResults(runId).map((c) => [c.caseId, c.passed]));
      const cmp = compareRuns(ids.map((i) => b.get(i)!), ids.map((i) => cand.get(i) ?? false), s.alpha);
      comparison = cmp;
      if (cmp.verdict === 'regression') reasons.push(`基準より有意に悪化しています(悪化 ${cmp.regressed} 問・改善 ${cmp.improved} 問、p = ${cmp.pValue.toFixed(4)})`);
    }
    return { runId, pass: reasons.length === 0, reasons, comparison, passRate: rep.passRate, interval: rep.interval };
  };
  const reportCsv = (runId: string) => stringifyCsv([['問題', '回数', '合格', '合格率', '分類', 'pass@k', '失敗した検査'], ...report(runId).results.map((c) => [c.caseId, c.samples, c.passes, c.rate, c.kind, c.passAt, c.failedChecks.join(' | ')])], { bom: true, guardFormulas: true });
  return { createSuite, record, report, setBaseline, gate, reportCsv };
}
