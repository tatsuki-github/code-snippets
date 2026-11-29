import { describe, expect, it } from 'vitest';
import { diffObjects } from './auditDiff';

describe('auditDiff', () => {
  it('変わった項目だけを、入れ子はドット区切りのパスで返す', () => {
    expect(diffObjects({ a: 1, b: { c: 2, d: 'same' } }, { a: 1, b: { c: 3, d: 'same' } })).toEqual([{ path: 'b.c', before: 2, after: 3 }]);
    expect(diffObjects({ a: 1 }, { a: 1 })).toEqual([]);
  });
  it('追加・削除された項目は undefined との差として記録する', () => {
    expect(diffObjects({ a: 1 }, { a: 1, b: 2 })).toEqual([{ path: 'b', before: undefined, after: 2 }]);
    expect(diffObjects({ a: 1, b: 2 }, { a: 1 })).toEqual([{ path: 'b', before: 2, after: undefined }]);
  });
  it('機密キー（password など）は値を伏せる（変更があったことだけ残す）', () => {
    expect(diffObjects({ name: 'a', password: 'old' }, { name: 'a', password: 'new' })).toEqual([{ path: 'password', before: '[REDACTED]', after: '[REDACTED]' }]);
    expect(diffObjects({ ApiKey: 'k1' }, { ApiKey: 'k2' })[0]).toMatchObject({ before: '[REDACTED]' });
  });
  it('追加・削除されたオブジェクトや配列の中の機密キーも伏せる', () => {
    const r = diffObjects({}, { user: { name: 'x', token: 'secret' }, list: [{ secret: 's' }] });
    expect(r).toEqual([
      { path: 'user', before: undefined, after: { name: 'x', token: '[REDACTED]' } },
      { path: 'list', before: undefined, after: [{ secret: '[REDACTED]' }] },
    ]);
  });
  it('updatedAt は既定で無視し、無視・伏せるキーは指定できる', () => {
    expect(diffObjects({ updatedAt: 1, a: 1 }, { updatedAt: 2, a: 1 })).toEqual([]);
    expect(diffObjects({ x: 1 }, { x: 2 }, { ignoreKeys: ['x'] })).toEqual([]);
    expect(diffObjects({ ssn: '1' }, { ssn: '2' }, { redactKeys: ['SSN'] })[0]).toMatchObject({ before: '[REDACTED]' });
  });
  it('日付・配列は中身で比較する（同じ時刻の Date は同じ）。配列は変わったらその配列全体を記録', () => {
    expect(diffObjects({ d: new Date('2026-01-01') }, { d: new Date('2026-01-01') })).toEqual([]);
    expect(diffObjects({ tags: ['a', 'b'] }, { tags: ['a', 'c'] })).toEqual([{ path: 'tags', before: ['a', 'b'], after: ['a', 'c'] }]);
  });
  it('ルートがオブジェクトでなければ (root)、NaN 同士は同じ値、変更の件数に上限がある', () => {
    expect(diffObjects(1, 2)).toEqual([{ path: '(root)', before: 1, after: 2 }]);
    expect(diffObjects({ n: NaN }, { n: NaN })).toEqual([]);
    const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['k' + i, i]));
    expect(diffObjects({}, many, { maxChanges: 5 })).toHaveLength(5);
  });
  it('循環参照があっても止まらない', () => {
    const a: Record<string, unknown> = { x: 1 };
    a.self = a;
    const b: Record<string, unknown> = { x: 2 };
    b.self = b;
    expect(() => diffObjects(a, b)).not.toThrow();
  });
  it('同じ形の循環参照どうしの比較でも、スタックあふれにならず差分なしになる', () => {
    const a: Record<string, unknown> = { x: 1, list: [1, 2] };
    a.self = a;
    const b: Record<string, unknown> = { x: 1, list: [1, 2] };
    b.self = b;
    expect(diffObjects(a, b)).toEqual([]);
    const c: Record<string, unknown> = { x: 1, list: [1, 3] };
    c.self = c;
    expect(diffObjects(a, c)).toEqual([{ path: 'list', before: [1, 2], after: [1, 3] }]);
  });
});
