import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PatchApplyError, applyUnifiedDiff, diffChars, diffLines, diffSequences, diffWords, parseUnifiedDiff, renderInlineHtml, unifiedDiff } from './textDiff';

const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const hasTool = (cmd: string) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0;
// 比較相手は GNU diff（--minimal で最小の編集）。macOS の Apple diff（FreeBSD 系）は最小でないことがあるので使わない
const isGnuDiff = () => /GNU diffutils/.test(spawnSync('diff', ['--version'], { encoding: 'utf8' }).stdout ?? '');
const tools = hasTool('diff') && hasTool('patch') && isGnuDiff();
const cost = (ops: { type: string; items: unknown[] }[]) => ops.filter((o) => o.type !== 'equal').reduce((n, o) => n + o.items.length, 0);
const rebuild = <T,>(ops: { type: string; items: T[] }[]) => ({ a: ops.filter((o) => o.type !== 'insert').flatMap((o) => o.items), b: ops.filter((o) => o.type !== 'delete').flatMap((o) => o.items) });

describe('diffSequences（最小の編集）', () => {
  it('既知の例（Myers 論文: ABCABBA → CBABAC は編集距離 5）と、空・同一・全置換', () => {
    const ops = diffSequences([...'ABCABBA'], [...'CBABAC']);
    expect(cost(ops)).toBe(5);
    expect(rebuild(ops)).toEqual({ a: [...'ABCABBA'], b: [...'CBABAC'] });
    expect(diffSequences([], [])).toEqual([]);
    expect(diffSequences([1, 2], [1, 2])).toEqual([{ type: 'equal', items: [1, 2] }]);
    expect(diffSequences([], [1])).toEqual([{ type: 'insert', items: [1] }]);
    expect(diffSequences([1], [])).toEqual([{ type: 'delete', items: [1] }]);
    expect(diffSequences([1, 2], [3, 4])).toEqual([{ type: 'delete', items: [1, 2] }, { type: 'insert', items: [3, 4] }]);
    expect(diffSequences([1, 2, 3], [1, 3])).toEqual([{ type: 'equal', items: [1] }, { type: 'delete', items: [2] }, { type: 'equal', items: [3] }]);
  });
  it('ランダムな列 2000 組で、編集列を適用すると b になり、編集距離が動的計画法の最小（LCS から計算）と一致する', () => {
    const r = rng(7);
    for (let n = 0; n < 2000; n++) {
      const alpha = 2 + Math.floor(r() * 4);
      const a = Array.from({ length: Math.floor(r() * 14) }, () => Math.floor(r() * alpha));
      const b = Array.from({ length: Math.floor(r() * 14) }, () => Math.floor(r() * alpha));
      const ops = diffSequences(a, b);
      expect(rebuild(ops), JSON.stringify({ a, b })).toEqual({ a, b });
      // LCS の長さ（動的計画法）から、最小の編集距離 = |a| + |b| - 2·LCS
      const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
      for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
      expect(cost(ops), JSON.stringify({ a, b })).toBe(a.length + b.length - 2 * dp[0]![0]!);
      for (const o of ops) expect(o.items.length).toBeGreaterThan(0);
      for (let i = 1; i < ops.length; i++) expect(ops[i]!.type).not.toBe(ops[i - 1]!.type); // 同じ種類は連結されている
    }
  });
  it('maxCost を超えたら最小ではないが正しい編集を返す。大きな入力でも時間内', () => {
    const a = Array.from({ length: 5000 }, (_, i) => i);
    const b = Array.from({ length: 5000 }, (_, i) => i + 100000);
    const t = Date.now();
    const ops = diffSequences(a, b, { maxCost: 500 });
    expect(Date.now() - t).toBeLessThan(3000);
    expect(rebuild(ops)).toEqual({ a, b });
    const big = Array.from({ length: 200_000 }, (_, i) => i);
    const big2 = big.slice(); big2[100_000] = -1; big2.splice(150_000, 3);
    const t2 = Date.now();
    expect(cost(diffSequences(big, big2))).toBe(5);
    expect(Date.now() - t2).toBeLessThan(3000);
  });
  it('equals を指定できる（大文字小文字を無視など）', () => {
    expect(diffSequences(['A', 'b'], ['a', 'B'], { equals: (x, y) => x.toLowerCase() === y.toLowerCase() })).toEqual([{ type: 'equal', items: ['A', 'b'] }]);
  });
});

describe('unifiedDiff（GNU diff -u・patch と照合）', () => {
  const sh = (cmd: string, args: string[], cwd: string, input?: string) => spawnSync(cmd, args, { cwd, input, encoding: 'utf8' });
  it('形式: ヘッダー・ハンクの範囲（1 行は省略・0 行は直前の行）・文脈 3 行・近いハンクは結合・改行なし', () => {
    expect(unifiedDiff('a\nb\nc\n', 'a\nb\nc\n')).toBe('');
    expect(unifiedDiff('a\nb\nc\n', 'a\nX\nc\n', { oldName: 'old', newName: 'new' })).toBe('--- old\n+++ new\n@@ -1,3 +1,3 @@\n a\n-b\n+X\n c\n');
    expect(unifiedDiff('', 'x\n')).toBe('--- a\n+++ b\n@@ -0,0 +1 @@\n+x\n');
    expect(unifiedDiff('x\n', '')).toBe('--- a\n+++ b\n@@ -1 +0,0 @@\n-x\n');
    expect(unifiedDiff('a\nb', 'a\nb\n')).toBe('--- a\n+++ b\n@@ -1,2 +1,2 @@\n a\n-b\n\\ No newline at end of file\n+b\n');
    const long = Array.from({ length: 30 }, (_, i) => `l${i}`).join('\n') + '\n';
    const d = unifiedDiff(long, long.replace('l2\n', 'L2\n').replace('l27\n', 'L27\n'));
    expect(d.match(/^@@/gm)).toHaveLength(2); // 離れた変更は別のハンク
    expect(d).toContain('@@ -1,6 +1,6 @@');
    const near = unifiedDiff(long, long.replace('l10\n', 'X\n').replace('l15\n', 'Y\n'));
    expect(near.match(/^@@/gm)).toHaveLength(1); // 文脈が重なるなら結合
    expect(unifiedDiff('a\nb\n', 'a\nb\nc\n', { context: 0 })).toContain('@@ -2,0 +3 @@');
  });
  it.skipIf(!tools)('GNU diff -u の出力と、変更行の数が一致し（最小）、自分の出力を GNU patch が適用すると新しいテキストになる: ランダムな 400 組（改行なし・空ファイル・重複行を含む）', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tdiff-'));
    try {
      const r = rng(11);
      const mk = () => {
        const n = Math.floor(r() * 25);
        const lines = Array.from({ length: n }, () => ['a', 'b', 'c', '', 'dup', 'x y', 'あ'][Math.floor(r() * 7)]!);
        return lines.length === 0 ? '' : lines.join('\n') + (r() < 0.2 ? '' : '\n');
      };
      for (let n = 0; n < 400; n++) {
        const a = mk();
        const b = r() < 0.3 ? mk() : a.split('\n').filter(() => r() > 0.15).concat(r() < 0.5 ? ['new'] : []).join('\n') + (r() < 0.8 ? '\n' : '');
        const bText = b === '\n' ? '' : b;
        writeFileSync(join(dir, 'a.txt'), a);
        writeFileSync(join(dir, 'b.txt'), bText);
        const mine = unifiedDiff(a, bText, { oldName: 'a.txt', newName: 'b.txt' });
        const gnu = sh('diff', ['-u', '--minimal', 'a.txt', 'b.txt'], dir).stdout;
        expect(mine === '', `空の判定 ${JSON.stringify({ a, bText })}`).toBe(gnu === '');
        if (mine === '') continue;
        const count = (d: string) => d.split('\n').filter((l) => /^[+-]/.test(l) && !/^(---|\+\+\+) /.test(l)).length;
        expect(count(mine), JSON.stringify({ a, bText })).toBe(count(gnu)); // 最小の編集と同じ数
        // 自分の diff を GNU patch で適用
        writeFileSync(join(dir, 'p.txt'), a);
        writeFileSync(join(dir, 'my.patch'), mine);
        const p = sh('patch', ['--quiet', '-s', 'p.txt', 'my.patch'], dir);
        expect(p.status, `${p.stdout}${p.stderr}\n${mine}`).toBe(0);
        expect(readFileSync(join(dir, 'p.txt'), 'utf8'), JSON.stringify({ a, bText, mine })).toBe(bText);
        // GNU diff の出力を、自分の applyUnifiedDiff で適用
        expect(applyUnifiedDiff(a, gnu), JSON.stringify({ a, bText, gnu })).toBe(bText);
      }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('applyUnifiedDiff', () => {
  const text = Array.from({ length: 40 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
  it('往復: unifiedDiff → applyUnifiedDiff で、必ず元に戻る（ランダム 1500 組）', () => {
    const r = rng(5);
    for (let n = 0; n < 1500; n++) {
      const mk = () => { const k = Math.floor(r() * 20); const ls = Array.from({ length: k }, () => ['a', 'b', 'c', '', 'z'][Math.floor(r() * 5)]!); return k === 0 ? '' : ls.join('\n') + (r() < 0.25 ? '' : '\n'); };
      const a = mk();
      const b = mk();
      const patch = unifiedDiff(a, b, { context: Math.floor(r() * 4) });
      expect(applyUnifiedDiff(a, patch), JSON.stringify({ a, b, patch })).toBe(b);
    }
  });
  it('行がずれていても、文脈が合う場所に適用する（オフセット）。ずれが大きすぎる・文脈が合わない場合は PatchApplyError で、元のテキストは変わらない', () => {
    const patch = unifiedDiff(text, text.replace('line 20\n', 'LINE 20\n'));
    const shifted = 'extra 1\nextra 2\nextra 3\n' + text;
    expect(applyUnifiedDiff(shifted, patch)).toBe(shifted.replace('line 20\n', 'LINE 20\n'));
    expect(() => applyUnifiedDiff('x\n'.repeat(60) + text, patch)).toThrow(PatchApplyError);
    expect(applyUnifiedDiff('x\n'.repeat(60) + text, patch, { maxOffset: 100 })).toContain('LINE 20');
    expect(() => applyUnifiedDiff(text.replace('line 19', 'changed'), patch)).toThrow(/文脈/);
    expect(() => applyUnifiedDiff('', patch)).toThrow(PatchApplyError);
  });
  it('複数のハンクで、前のハンクの行数の増減による位置のずれを扱う', () => {
    const next = text.replace('line 3\n', 'line 3\nadded 1\nadded 2\n').replace('line 30\n', '').replace('line 38\n', 'line 38\nend');
    expect(applyUnifiedDiff(text, unifiedDiff(text, next))).toBe(next);
  });
  it('不正なパッチ（ヘッダーと行数が合わない・解釈できない行）は PatchApplyError', () => {
    expect(() => applyUnifiedDiff('a\n', '@@ -1,2 +1,1 @@\n-a\n')).toThrow(/行数/);
    expect(() => applyUnifiedDiff('a\n', '@@ -1 +1 @@\n-a\n+b\ngarbage\n')).toThrow(/解釈できない/);
    expect(parseUnifiedDiff('')).toEqual([]);
    expect(applyUnifiedDiff('a\n', '')).toBe('a\n'); // ハンクがなければそのまま
    expect(applyUnifiedDiff('a\nb\n', '--- x\n+++ y\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n')).toBe('a\nc\n');
  });
});

describe('語・文字単位と HTML への描画', () => {
  it('diffWords: 英単語・日本語（1 文字ずつ）・空白。diffChars: サロゲートペア', () => {
    expect(diffWords('the quick fox', 'the slow fox')).toEqual([{ type: 'equal', items: ['the', ' '] }, { type: 'delete', items: ['quick'] }, { type: 'insert', items: ['slow'] }, { type: 'equal', items: [' ', 'fox'] }]);
    expect(renderInlineHtml(diffWords('今日は晴れです', '今日は雨です'))).toBe('今日は<del>晴れ</del><ins>雨</ins>です');
    expect(diffChars('a𠮷b', 'a吉b')).toEqual([{ type: 'equal', items: ['a'] }, { type: 'delete', items: ['𠮷'] }, { type: 'insert', items: ['吉'] }, { type: 'equal', items: ['b'] }]);
    expect(diffLines('a\nb\n', 'a\nc\n').map((o) => o.type)).toEqual(['equal', 'delete', 'insert']);
  });
  it('renderInlineHtml は HTML をエスケープする（差分の内容で XSS にならない）', () => {
    const html = renderInlineHtml(diffWords('<b>x</b>', '<script>alert(1)</script>'));
    expect(html).not.toContain('<script>');
    expect(html).not.toMatch(/<(?!\/?(del|ins)>)/);
    expect(html).toContain('&lt;');
  });
  it('語の再構成: ops から元の文字列が復元できる', () => {
    const r = rng(3);
    for (let n = 0; n < 300; n++) {
      const mk = () => Array.from({ length: Math.floor(r() * 10) }, () => ['foo', 'bar', ' ', '日本', '😀', ',', 'x1'][Math.floor(r() * 7)]).join('');
      const a = mk();
      const b = mk();
      const { a: ra, b: rb } = rebuild(diffWords(a, b));
      expect([ra.join(''), rb.join('')]).toEqual([a, b]);
    }
  });
});
