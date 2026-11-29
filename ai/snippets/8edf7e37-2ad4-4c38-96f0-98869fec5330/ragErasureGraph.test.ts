import { describe, expect, it } from 'vitest';
import { planRagErasure } from './ragErasureGraph';

type A = Parameters<typeof planRagErasure>[0]['rows'][number];
const row = (id: string, kind: A['kind'], parents: string[] = [], tenant = 't1'): A => ({ id, tenant, kind, parents });
const inv = (rows: A[], complete = true) => ({ complete, rows });
const rows = [
  row('s1', 'source'), row('s2', 'source'),
  row('c1', 'chunk', ['s1']), row('c2', 'chunk', ['s1']), row('c3', 'chunk', ['s2']),
  row('e1', 'embedding', ['c1']), row('e2', 'embedding', ['c2']), row('e3', 'embedding', ['c3']),
  row('a1', 'answer-cache', ['c1', 'c3']), // 2 つの資料から作られた回答キャッシュ
];

describe('planRagErasure（資料の削除依頼で、派生物をすべて洗い出す）', () => {
  it('資料 s1 から派生した全資産（チャンク・埋め込み・回答キャッシュ）を、id 順に返す', () => {
    expect(planRagErasure(inv(rows), 't1', 's1').map((x) => x.id)).toEqual(['a1', 'c1', 'c2', 'e1', 'e2', 's1']);
  });
  it('複数の資料にまたがる回答キャッシュは、どちらの資料の削除でも対象になる', () => {
    expect(planRagErasure(inv(rows), 't1', 's2').map((x) => x.id)).toEqual(['a1', 'c3', 'e3', 's2']);
  });
  it('種類つきで返す。他の資料の資産は含めない', () => {
    const plan = planRagErasure(inv(rows), 't1', 's2');
    expect(plan.find((x) => x.id === 'e3')).toEqual({ id: 'e3', kind: 'embedding' });
    expect(plan.some((x) => x.id === 'c1')).toBe(false);
  });
  it('他のテナントの資産は見ない（同じ id があっても混ざらない）', () => {
    const other = [...rows, row('s1', 'source', [], 't2'), row('cx', 'chunk', ['s1'], 't2')];
    expect(planRagErasure(inv(other), 't1', 's1').map((x) => x.id)).toEqual(['a1', 'c1', 'c2', 'e1', 'e2', 's1']);
    expect(planRagErasure(inv(other), 't2', 's1').map((x) => x.id)).toEqual(['cx', 's1']);
  });
  it('資産の一覧が完全でない・資料が見つからない・資料でないものを指定したら TypeError（削除漏れを黙って通さない）', () => {
    expect(() => planRagErasure(inv(rows, false), 't1', 's1')).toThrow(TypeError);
    expect(() => planRagErasure(inv(rows), 't1', 'nope')).toThrow(TypeError);
    expect(() => planRagErasure(inv(rows), 't1', 'c1')).toThrow(TypeError);
    expect(() => planRagErasure(inv(rows), '', 's1')).toThrow(TypeError);
    expect(() => planRagErasure(inv(rows), 't1', '')).toThrow(TypeError);
  });
  it('系譜の不整合（親が一覧にない・資料に親がある・派生物に親がない・重複 id・自己参照）は TypeError', () => {
    expect(() => planRagErasure(inv([row('s1', 'source'), row('c1', 'chunk', ['ghost'])]), 't1', 's1')).toThrow(TypeError);
    expect(() => planRagErasure(inv([row('s1', 'source', ['x'])]), 't1', 's1')).toThrow(TypeError);
    expect(() => planRagErasure(inv([row('s1', 'source'), row('c1', 'chunk', [])]), 't1', 's1')).toThrow(TypeError);
    expect(() => planRagErasure(inv([row('s1', 'source'), row('s1', 'source')]), 't1', 's1')).toThrow(TypeError);
    expect(() => planRagErasure(inv([row('s1', 'source'), row('c1', 'chunk', ['c1'])]), 't1', 's1')).toThrow(TypeError);
  });
  it('循環があっても止まる', () => {
    const cyc = [row('s1', 'source'), row('c1', 'chunk', ['s1', 'c2']), row('c2', 'chunk', ['c1'])];
    expect(planRagErasure(inv(cyc), 't1', 's1').map((x) => x.id)).toEqual(['c1', 'c2', 's1']);
  });
});
