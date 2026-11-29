import { describe, expect, it } from 'vitest';
import { auditUnifiedDiff } from './unifiedDiffHunks';

const HEAD = '--- a/f.txt\n+++ b/f.txt\n';

describe('auditUnifiedDiff', () => {
  it('1 つのハンクの追加・削除行を数え、範囲を返す', () => {
    const r = auditUnifiedDiff(`${HEAD}@@ -1,3 +1,3 @@\n a\n-b\n+B\n c\n`);
    expect(r).toEqual({ added: 1, removed: 1, hunks: [{ oldStart: 1, oldCount: 3, newStart: 1, newCount: 3, added: 1, removed: 1 }] });
  });
  it('複数のハンクを合算する。行数省略（-5 +5）は 1 行。見出しの後ろの関数名は無視', () => {
    const r = auditUnifiedDiff(`${HEAD}@@ -1,2 +1,3 @@ function foo()\n a\n+b\n c\n@@ -10 +11 @@\n-x\n+y\n`);
    expect(r.added).toBe(2);
    expect(r.removed).toBe(1);
    expect(r.hunks.map((h) => [h.oldStart, h.oldCount, h.newStart, h.newCount])).toEqual([[1, 2, 1, 3], [10, 1, 11, 1]]);
  });
  it('新規ファイル（-0,0）・削除ファイル（+0,0）と、改行なしの印を許す。CRLF も読める', () => {
    expect(auditUnifiedDiff('--- /dev/null\n+++ b/n.txt\n@@ -0,0 +1,2 @@\n+a\n+b\n')).toMatchObject({ added: 2, removed: 0 });
    expect(auditUnifiedDiff('--- a/o.txt\n+++ /dev/null\n@@ -1,2 +0,0 @@\n-a\n-b\n')).toMatchObject({ added: 0, removed: 2 });
    expect(auditUnifiedDiff(`${HEAD}@@ -1 +1 @@\n-a\n\\ No newline at end of file\n+b\n\\ No newline at end of file\n`)).toMatchObject({ added: 1, removed: 1 });
    expect(auditUnifiedDiff('--- a\r\n+++ b\r\n@@ -1 +1 @@\r\n-a\r\n+b\r\n')).toMatchObject({ added: 1, removed: 1 });
  });
  it('行数がヘッダーと合わない（多い・少ない）は SyntaxError', () => {
    expect(() => auditUnifiedDiff(`${HEAD}@@ -1,3 +1,3 @@\n a\n-b\n+B\n`)).toThrow(SyntaxError); // 足りない
    expect(() => auditUnifiedDiff(`${HEAD}@@ -1,1 +1,1 @@\n a\n-b\n+B\n`)).toThrow(SyntaxError); // 多い
    expect(() => auditUnifiedDiff(`${HEAD}@@ -1,2 +1,2 @@\n-a\n+b\n c\n d\n`)).toThrow(SyntaxError);
  });
  it('ファイル見出しなし・ハンクなし・壊れたハンク見出し・不正な行・不正な範囲は SyntaxError', () => {
    expect(() => auditUnifiedDiff('@@ -1 +1 @@\n-a\n+b\n')).toThrow(SyntaxError);
    expect(() => auditUnifiedDiff('--- a\n')).toThrow(SyntaxError);
    expect(() => auditUnifiedDiff(HEAD)).toThrow(SyntaxError);
    expect(() => auditUnifiedDiff(`${HEAD}@@ bad @@\n a\n`)).toThrow(SyntaxError);
    expect(() => auditUnifiedDiff(`${HEAD}@@ -1 +1 @@\n!a\n`)).toThrow(SyntaxError);
    expect(() => auditUnifiedDiff(`${HEAD}@@ -0,3 +1,3 @@\n a\n a\n a\n`)).toThrow(SyntaxError); // 開始 0 なのに行がある
    expect(() => auditUnifiedDiff(`${HEAD}@@ -1,0 +1,0 @@\n`)).toThrow(SyntaxError); // 両方 0 行
  });
});
