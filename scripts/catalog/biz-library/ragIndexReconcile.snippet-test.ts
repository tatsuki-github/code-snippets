import { describe, expect, it } from 'vitest';
import { reconcileRagIndex } from './ragIndexReconcile';

const e = (id: string, text = 't', acl = 'a', revision = 1) => ({ id, textDigest: text, aclDigest: acl, revision });

describe('ragIndexReconcile', () => {
  it('新規・本文の変更は再埋め込み、権限だけの変更はメタデータ更新、消えた文書は削除', () => {
    const prev = [e('keep'), e('edited'), e('acl'), e('gone')];
    const snap = { complete: true, documents: [e('keep'), e('edited', 't2', 'a', 2), e('acl', 't', 'a2', 2), e('new')] };
    expect(reconcileRagIndex(prev, snap)).toEqual({ embed: ['edited', 'new'], metadata: ['acl'], remove: ['gone'] });
  });
  it('変更が無ければ何もしない', () => {
    expect(reconcileRagIndex([e('a')], { complete: true, documents: [e('a')] })).toEqual({ embed: [], metadata: [], remove: [] });
  });
  it('本文が同じで版だけ進んだ場合はメタデータ更新', () => {
    expect(reconcileRagIndex([e('a')], { complete: true, documents: [e('a', 't', 'a', 2)] }).metadata).toEqual(['a']);
  });
  it('一覧が不完全（取得の途中）なら、消えた文書の削除と誤認しないよう拒否する', () => {
    expect(() => reconcileRagIndex([e('a')], { complete: false, documents: [] })).toThrow('Incomplete');
  });
  it('版の巻き戻り・同じ版で内容が違う・重複した ID は拒否する', () => {
    expect(() => reconcileRagIndex([e('a', 't', 'a', 3)], { complete: true, documents: [e('a', 't', 'a', 2)] })).toThrow('Nonmonotonic');
    expect(() => reconcileRagIndex([e('a')], { complete: true, documents: [e('a', 'other')] })).toThrow('Nonmonotonic');
    expect(() => reconcileRagIndex([], { complete: true, documents: [e('a'), e('a')] })).toThrow('Invalid RAG inventory item');
    expect(() => reconcileRagIndex([], { complete: true, documents: [e('a', 't', 'a', 0)] })).toThrow(TypeError);
  });
});
