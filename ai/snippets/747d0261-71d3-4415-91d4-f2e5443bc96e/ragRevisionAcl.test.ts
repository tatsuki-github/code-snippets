import { describe, expect, it } from 'vitest';
import { selectRagVisibleRevisions } from './ragRevisionAcl';

const rev = (id: string, version: number, over = {}) => ({ id, tenant: 't1', version, effectiveAt: 100, removed: false, groups: ['staff'], ...over });
const viewer = (groups: string[] = ['staff'], now = 200) => ({ tenant: 't1', groups: new Set(groups), now });

describe('ragRevisionAcl', () => {
  it('各文書の、発効済みの最新版だけを見せる', () => {
    expect(selectRagVisibleRevisions([rev('d1', 1), rev('d1', 2), rev('d2', 1)], viewer())).toEqual([{ id: 'd1', version: 2 }, { id: 'd2', version: 1 }]);
  });
  it('発効前（未来）の版は無視し、発効済みの旧版を見せ続ける', () => {
    expect(selectRagVisibleRevisions([rev('d1', 1), rev('d1', 2, { effectiveAt: 300 })], viewer())).toEqual([{ id: 'd1', version: 1 }]);
    expect(selectRagVisibleRevisions([rev('d1', 2, { effectiveAt: 200 })], viewer())).toEqual([{ id: 'd1', version: 2 }]);
  });
  it('最新版が削除済みなら、古い版へ戻らず文書ごと見えなくする', () => {
    expect(selectRagVisibleRevisions([rev('d1', 1), rev('d1', 2, { removed: true })], viewer())).toEqual([]);
  });
  it('最新版の権限（グループ）で判定し、旧版の権限は使わない', () => {
    const rows = [rev('d1', 1, { groups: ['staff'] }), rev('d1', 2, { groups: ['legal'] })];
    expect(selectRagVisibleRevisions(rows, viewer(['staff']))).toEqual([]);
    expect(selectRagVisibleRevisions(rows, viewer(['legal']))).toEqual([{ id: 'd1', version: 2 }]);
  });
  it('他のテナントの行は、壊れていても無視する', () => {
    expect(selectRagVisibleRevisions([rev('d1', 1), { ...rev('x', 0), tenant: 't2' }], viewer())).toEqual([{ id: 'd1', version: 1 }]);
  });
  it('壊れた行・同じ（id, 版）の重複・不正な閲覧者は拒否する', () => {
    expect(() => selectRagVisibleRevisions([rev('d1', 0)], viewer())).toThrow(TypeError);
    expect(() => selectRagVisibleRevisions([rev('d1', 1, { groups: [''] })], viewer())).toThrow(TypeError);
    expect(() => selectRagVisibleRevisions([rev('d1', 1), rev('d1', 1)], viewer())).toThrow('Duplicate');
    expect(() => selectRagVisibleRevisions([], { tenant: '', groups: new Set(), now: 1 })).toThrow(TypeError);
  });
});
