import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyPatch, evaluateGolden, compareResults, type GoldenSet } from '../src/harness';
import { loanExistence } from '../src/rules/loanExistence';
import { runKernel } from '../src/kernel/kernel';
import { goodCase } from './fixtures';

const set = JSON.parse(readFileSync('fixtures/golden-set.json', 'utf8')) as GoldenSet;

describe('評価セット（AC-01 / AC-10）', () => {
  const report = evaluateGolden(set, loanExistence);
  it.each(report.cases.map((c) => [c.name, c] as const))('%s', (_n, c) => { expect(c.problems).toEqual([]); });
  it('仕込み不備は全件検出し、正常ケースの誤検知は 0', () => {
    expect(report.defects.total).toBeGreaterThanOrEqual(20);
    expect(report.defects.detected).toBe(report.defects.total);
    expect(report.clean.total).toBeGreaterThanOrEqual(4);
    expect(report.clean.falsePositives).toBe(0);
  });
  it('base は tests の fixtures と同じ内容（評価セットが実装のテストデータとずれていない）', () => {
    const a = goodCase() as never as Record<string, unknown>;
    const b = set.base as never as Record<string, unknown>;
    expect(compareResults({ ...a, caseId: '', ref: {} }, { ...b, caseId: '', ref: {} }).diffs.filter((d) => !d.path.includes('/ref'))).toEqual([]);
  });
  it('期待が実装と食い違えば検出できる（ハーネス自身の確認）', () => {
    const broken: GoldenSet = { ...set, cases: [{ ...set.cases[4]!, expect: { overall: 'Passed', outcomes: { 'BL-001@L2': 'Pass' } } }] };
    const r = evaluateGolden(broken, loanExistence);
    expect(r.mismatches).toBe(1);
    expect(r.cases[0]!.problems.join()).toMatch(/期待/);
  });
  it('JSON Patch: add / replace / remove（配列と末尾追加）。元の文書は変更しない', () => {
    const doc = { a: [1, 2, 3], o: { x: 1 } };
    const out = applyPatch(doc, [{ op: 'add', path: '/a/-', value: 4 }, { op: 'remove', path: '/a/0' }, { op: 'replace', path: '/o/x', value: 9 }, { op: 'add', path: '/o/y', value: 1 }]);
    expect(out).toEqual({ a: [2, 3, 4], o: { x: 9, y: 1 } });
    expect(doc).toEqual({ a: [1, 2, 3], o: { x: 1 } });
    expect(() => applyPatch(doc, [{ op: 'replace', path: '/zzz/x', value: 1 }])).toThrow(/not found/);
  });
  it('実行結果は凍結した期待（ゴールデン結果）と差分ゼロ: base の全体結果と全個別結果', () => {
    const r = runKernel(set.base, loanExistence);
    expect(r.overall).toBe('Passed');
    expect(r.findings.filter((f) => f.outcome === 'Pass').length).toBe(13); // 8 ルール × 2 件 + 網羅性 1 件 − 適用外 4 件
    expect(r.findings.filter((f) => f.outcome === 'NotApplicable').map((f) => `${f.ruleId}@${f.scopeId}`)).toEqual(['BL-008@L1', 'BL-008@L2']);
  });
});
