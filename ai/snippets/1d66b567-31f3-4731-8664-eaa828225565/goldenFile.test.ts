import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { assertGolden, compareGolden, GoldenMismatchError, lineDiff } from './goldenFile';

let dir = '';
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'golden-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('goldenFile', () => {
  it('無ければ作り、次からは比べる', () => {
    const p = join(dir, 'sub', 'a.txt');
    expect(compareGolden(p, 'x\ny', { allowCreate: true, update: false }).status).toBe('created');
    expect(readFileSync(p, 'utf8')).toBe('x\ny\n');
    expect(compareGolden(p, 'x\ny\n', { update: false }).status).toBe('match');
  });
  it('CI では作らずに失敗（missing）', () => {
    const r = compareGolden(join(dir, 'b.txt'), 'x', {
      allowCreate: false,
      update: false,
    });
    expect(r.status).toBe('missing');
    expect(() =>
      assertGolden(join(dir, 'b.txt'), 'x', {
        allowCreate: false,
        update: false,
      }),
    ).toThrow(/期待ファイルがありません/);
  });
  it('改行コードと末尾の改行の違いは無視する', () => {
    const p = join(dir, 'c.txt');
    writeFileSync(p, 'a\r\nb\r\n\r\n');
    expect(compareGolden(p, 'a\nb', { update: false }).status).toBe('match');
  });
  it('違えば差分つき。update なら上書き', () => {
    const p = join(dir, 'd.txt');
    writeFileSync(p, 'l1\nl2\nl3\n');
    const r = compareGolden(p, 'l1\nL2\nl3\n', { update: false });
    expect(r.status).toBe('mismatch');
    if (r.status === 'mismatch') expect(r.diff).toBe('--- 期待\n+++ 実際\n@@ -1,3 +1,3 @@\n l1\n-l2\n+L2\n l3');
    expect(() => assertGolden(p, 'zzz', { update: false })).toThrow(GoldenMismatchError);
    expect(compareGolden(p, 'new', { update: true }).status).toBe('updated');
    expect(readFileSync(p, 'utf8')).toBe('new\n');
  });
  it('normalize で毎回変わる部分を比べない', () => {
    const p = join(dir, 'e.txt');
    writeFileSync(p, '発行 2026-01-01\n');
    expect(
      compareGolden(p, '発行 2026-11-25', {
        update: false,
        normalize: (s) => s.replace(/\d{4}-\d{2}-\d{2}/, 'DATE'),
      }).status,
    ).toBe('match');
  });
  it('lineDiff は離れた変更を別の塊にし、前後 context 行だけ出す', () => {
    const a = Array.from({ length: 20 }, (_, i) => `line${i + 1}`).join('\n');
    const b = a.replace('line2\n', 'LINE2\n').replace('line18', 'line18\nadded');
    const d = lineDiff(a, b, 1);
    expect(d.split('\n')).toEqual(['--- 期待', '+++ 実際', '@@ -1,3 +1,3 @@', ' line1', '-line2', '+LINE2', ' line3', '@@ -18,2 +18,3 @@', ' line18', '+added', ' line19']);
  });
  it('大きなファイルでも止まらない', () => {
    const a = Array.from({ length: 5000 }, (_, i) => `r${i}`).join('\n');
    const b = Array.from({ length: 5000 }, (_, i) => `s${i}`).join('\n');
    const d = lineDiff(a, b, 0);
    expect(d.split('\n').filter((l) => l.startsWith('-')).length).toBe(5001); // '--- 期待' を含む
  });
});
