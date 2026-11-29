import { describe, expect, it } from 'vitest';
import { gateLlmEvalSlices } from './llmEvalSliceGate';

const rows = (locale: string, topic: string, results: boolean[], prefix = locale + topic) => results.map((passed, i) => ({ id: `${prefix}-${i}`, locale, topic, passed }));
const rule = (over = {}) => ({ locale: 'ja', topic: 'billing', minimumCases: 2, minimumPassRate: 0.5, ...over });

describe('llmEvalSliceGate', () => {
  it('各スライス（言語×話題）が件数・合格率の基準を満たせば ok', () => {
    expect(gateLlmEvalSlices(rows('ja', 'billing', [true, false]), [rule()])).toEqual({ ok: true, slices: [{ locale: 'ja', topic: 'billing', total: 2, rate: 0.5, status: 'passed' }] });
  });
  it('合格率が基準未満なら failed。全体の平均が高くても、弱いスライスで落とす', () => {
    const data = [...rows('ja', 'billing', [true, false, false]), ...rows('en', 'billing', Array(30).fill(true))];
    const r = gateLlmEvalSlices(data, [rule(), rule({ locale: 'en' })]);
    expect(r.ok).toBe(false);
    expect(r.slices.map((s) => s.status)).toEqual(['failed', 'passed']);
  });
  it('件数が足りない・1 件も無いスライスは insufficient（高い合格率でも通さない）', () => {
    expect(gateLlmEvalSlices(rows('ja', 'billing', [true]), [rule()]).slices[0]).toMatchObject({ total: 1, rate: 1, status: 'insufficient' });
    expect(gateLlmEvalSlices([], [rule()])).toEqual({ ok: false, slices: [{ locale: 'ja', topic: 'billing', total: 0, rate: null, status: 'insufficient' }] });
  });
  it('方針に無いスライスの結果は判定に影響しない', () => {
    expect(gateLlmEvalSlices([...rows('ja', 'billing', [true, true]), ...rows('fr', 'x', [false])], [rule()]).ok).toBe(true);
  });
  it('基準ちょうどの合格率は通る', () => {
    expect(gateLlmEvalSlices(rows('ja', 'billing', [true, true, false, false]), [rule()]).slices[0]!.status).toBe('passed');
  });
  it('方針が空・重複・不正、結果の ID 重複は拒否する', () => {
    expect(() => gateLlmEvalSlices([], [])).toThrow(TypeError);
    expect(() => gateLlmEvalSlices([], [rule(), rule()])).toThrow(TypeError);
    expect(() => gateLlmEvalSlices([], [rule({ minimumPassRate: 1.1 })])).toThrow(TypeError);
    expect(() => gateLlmEvalSlices([], [rule({ minimumCases: 0 })])).toThrow(TypeError);
    expect(() => gateLlmEvalSlices([{ id: 'x', locale: 'ja', topic: 't', passed: true }, { id: 'x', locale: 'ja', topic: 't', passed: false }], [rule()])).toThrow(TypeError);
  });
});
