import { describe, expect, it } from 'vitest';
import { reviewResearchEvidence } from './assistantResearchEvidence';

const claims = [{ id: 'c1', maxAge: 100 }];
const ev = (claim: string, source: string, publishedAt: number, stance: 'supports' | 'contradicts' = 'supports') => ({ claim, source, publishedAt, stance });

describe('assistantResearchEvidence', () => {
  it('新しい裏付けがあれば supported。根拠の出典を重複なく名前順で返す', () => {
    expect(reviewResearchEvidence(claims, [ev('c1', 'zeta', 950), ev('c1', 'alpha', 990), ev('c1', 'alpha', 980)], 1000)).toEqual([{ id: 'c1', status: 'supported', sources: ['alpha', 'zeta'] }]);
  });
  it('反証だけなら contradicted、裏付けと反証の両方があれば conflict', () => {
    expect(reviewResearchEvidence(claims, [ev('c1', 's', 990, 'contradicts')], 1000)[0]!.status).toBe('contradicted');
    expect(reviewResearchEvidence(claims, [ev('c1', 's1', 990), ev('c1', 's2', 990, 'contradicts')], 1000)[0]!.status).toBe('conflict');
  });
  it('古すぎる（有効期間を過ぎた）・未来の日付の根拠は数えず、根拠が無ければ missing', () => {
    expect(reviewResearchEvidence(claims, [ev('c1', 's', 800)], 1000)[0]).toEqual({ id: 'c1', status: 'missing', sources: [] });
    expect(reviewResearchEvidence(claims, [ev('c1', 's', 1001)], 1000)[0]!.status).toBe('missing');
    expect(reviewResearchEvidence(claims, [ev('c1', 's', 900)], 1000)[0]!.status).toBe('supported'); // ちょうど有効期間の端
    expect(reviewResearchEvidence(claims, [], 1000)[0]!.status).toBe('missing');
  });
  it('古い反証は無視する（古い反証で、新しい裏付けを conflict にしない）', () => {
    expect(reviewResearchEvidence(claims, [ev('c1', 's1', 990), ev('c1', 's2', 100, 'contradicts')], 1000)[0]!.status).toBe('supported');
  });
  it('主張ごとに有効期間を変えられ、他の主張の根拠は混ざらない', () => {
    const r = reviewResearchEvidence([{ id: 'a', maxAge: 10 }, { id: 'b', maxAge: 1000 }], [ev('a', 's', 500), ev('b', 's', 500)], 1000);
    expect(r.map((x) => x.status)).toEqual(['missing', 'supported']);
  });
  it('不正な根拠・有効期間・時刻は拒否する', () => {
    expect(() => reviewResearchEvidence(claims, [ev('c1', '', 1)], 1000)).toThrow(TypeError);
    expect(() => reviewResearchEvidence(claims, [ev('c1', 's', 1, 'maybe' as never)], 1000)).toThrow(TypeError);
    expect(() => reviewResearchEvidence([{ id: 'c', maxAge: -1 }], [], 1000)).toThrow(TypeError);
    expect(() => reviewResearchEvidence(claims, [], 1.5)).toThrow(TypeError);
  });
});
