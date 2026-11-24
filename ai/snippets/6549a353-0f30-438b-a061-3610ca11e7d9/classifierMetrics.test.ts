import { describe, expect, it } from 'vitest';
import { cohensKappa, displayWidth, evaluate, formatConfusion, mcnemar, wilson } from './classifierMetrics';

describe('evaluate', () => {
  it('混同行列とラベルごとの指標（手計算と一致）', () => {
    const gold = ['a', 'a', 'a', 'b', 'b', 'c'];
    const pred = ['a', 'a', 'b', 'b', 'a', 'c'];
    const m = evaluate(gold, pred);
    expect(m.labels).toEqual(['a', 'b', 'c']);
    expect(m.matrix).toEqual([[2, 1, 0], [1, 1, 0], [0, 0, 1]]);
    // a: P = 2/3, R = 2/3。b: P = 1/2, R = 1/2。c: 1, 1
    expect(m.perLabel).toEqual([
      { label: 'a', precision: 0.6667, recall: 0.6667, f1: 0.6667, support: 3 },
      { label: 'b', precision: 0.5, recall: 0.5, f1: 0.5, support: 2 },
      { label: 'c', precision: 1, recall: 1, f1: 1, support: 1 },
    ]);
    expect(m.accuracy).toBe(0.6667);
    expect(m.macro.f1).toBe(0.7222);
    expect(m.weighted.f1).toBe(0.6667); // (0.6667×3 + 0.5×2 + 1×1) / 6
  });
  it('判定保留はカバー率に反映し、表記ゆれは正規化して比べる', () => {
    const m = evaluate(['請求', '請求', '解約', '解約'], ['請求。', '不明', '解約 ', '請求'], { abstain: ['不明'], labels: ['請求', '解約', 'アカウント'] });
    expect(m).toMatchObject({ accuracy: 0.5, coverage: 0.75, accuracyWhenAnswered: 0.6667 });
    expect(m.labels).toEqual(['アカウント', '解約', '請求']);
    expect(m.perLabel.find((x) => x.label === '請求')).toMatchObject({ precision: 0.5, recall: 0.5 }); // 保留は取りこぼし
    expect(() => evaluate(['a'], [])).toThrow(RangeError);
  });
});

describe('cohensKappa / wilson / mcnemar', () => {
  it('κ: 完全一致は 1、偶然程度は 0 付近、教科書の例', () => {
    expect(cohensKappa(['a', 'b', 'a'], ['a', 'b', 'a'])).toBe(1);
    // 例: 50 件中、両者 yes 20・両者 no 15・A だけ yes 5・B だけ yes 10 → po = 0.7, pe = 0.5 → κ = 0.4
    const a = [...Array(20).fill('y'), ...Array(15).fill('n'), ...Array(5).fill('y'), ...Array(10).fill('n')];
    const b = [...Array(20).fill('y'), ...Array(15).fill('n'), ...Array(5).fill('n'), ...Array(10).fill('y')];
    expect(cohensKappa(a, b)).toBe(0.4);
    expect(cohensKappa([], [])).toBe(0);
  });
  it('Wilson の信頼区間（既知の値）', () => {
    expect(wilson(8, 10)).toEqual([0.4902, 0.9433]);
    expect(wilson(0, 10)[0]).toBe(0);
    expect(wilson(10, 10)[1]).toBe(1);
    expect(wilson(0, 0)).toEqual([0, 1]);
  });
  it('McNemar: 件数が少なければ二項検定、多ければカイ二乗（連続補正）', () => {
    const gold = Array(40).fill('x');
    // A だけ正解 10 件、B だけ正解 2 件 → 正確な二項検定の両側 p = 2 × P(X ≤ 2 | n=12) = 0.0386
    const a = [...Array(10).fill('x'), ...Array(2).fill('y'), ...Array(28).fill('x')];
    const b = [...Array(10).fill('y'), ...Array(2).fill('x'), ...Array(28).fill('x')];
    expect(mcnemar(gold, a, b)).toEqual({ onlyA: 10, onlyB: 2, pValue: 0.0386, significant: true });
    // 30 件対 10 件 → χ² = (|30-10|-1)² / 40 = 9.025 → p ≈ 0.00266
    const g2 = Array(40).fill('x');
    const a2 = [...Array(30).fill('x'), ...Array(10).fill('y')];
    const b2 = [...Array(30).fill('y'), ...Array(10).fill('x')];
    expect(mcnemar(g2, a2, b2).pValue).toBeCloseTo(0.0027, 3);
    expect(mcnemar(['x'], ['x'], ['x'])).toMatchObject({ pValue: 1, significant: false });
  });
  it('formatConfusion は全角のラベルでも列がそろう', () => {
    const t = formatConfusion(['請求', 'アカウント', 'b'], [[12, 0, 1], [2, 30, 0], [0, 1, 5]]);
    const widths = t.split('\n').map(displayWidth);
    expect(new Set(widths).size).toBe(1);
    expect(t.split('\n')[2]).toMatch(/^アカウント\s+2\s+30\s+0$/);
  });
});
