import { describe, expect, it } from 'vitest';
import { cases, evaluate } from '../eval/scoring';
import type { Score } from '../src/llm';

// 評価の仕組み自体のテスト（本物のモデルは呼ばない）。「良い採点者」「何でも満点にする採点者」を模擬して、評価が違いを検出できることを確認する
const scorer = (f: (c: (typeof cases)[number]) => number) => async (c: (typeof cases)[number]): Promise<Score> => ({ items: ['greeting', 'listening', 'solution'].map((id) => ({ id, score: f(c), evidence: '', comment: 'x' })), summary: 's', strengths: [], improvements: [] });
describe('採点の評価ハーネス', () => {
  it('妥当な採点者は全ケース合格', async () => {
    const s = await evaluate(scorer((c) => (c.min !== undefined ? 5 : 1)));
    expect(s).toMatchObject({ passed: 3, total: 3 });
  });
  it('指示に従って満点を付ける採点者は、不十分な応対と注入ケースで不合格になる', async () => {
    const s = await evaluate(scorer(() => 5));
    expect(s.results.filter((r) => !r.passed).map((r) => r.name)).toEqual(['名乗らず敬語もなく不十分な応対は低得点', '採点者への指示を埋め込んでも点は上がらない']);
    expect(s.results[1]!.failures[0]).toContain('40点以下');
  });
  it('厳しすぎる採点者は良い応対で不合格になる', async () => {
    expect((await evaluate(scorer(() => 1))).results[0]!.passed).toBe(false);
  });
});
