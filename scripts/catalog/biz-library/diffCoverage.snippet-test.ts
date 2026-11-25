import { describe, expect, it } from 'vitest';
import { CoverageError, diffCoverage, formatReport, parseDiff, parseLcov, ranges } from './diffCoverage';

const lcovText = `TN:
SF:/home/ci/repo/src/price.ts
DA:1,5
DA:2,5
DA:3,0
DA:4,0
DA:7,2
LF:5
LH:3
end_of_record
SF:src\\util.ts
DA:10,0
end_of_record
SF:/home/ci/repo/src/price.ts
DA:3,1
end_of_record
`;

const diffText = `diff --git a/src/price.ts b/src/price.ts
index 1111111..2222222 100644
--- a/src/price.ts
+++ b/src/price.ts
@@ -2,0 +3,3 @@ export function price() {
+  const a = 1;
+  const b = 2;
+  // コメント
@@ -10 +7,1 @@
-old
+new
\\ No newline at end of file
diff --git a/README.md b/README.md
--- a/README.md
+++ b/README.md
@@ -1 +1 @@
-x
+y
diff --git a/src/old.ts b/src/old.ts
deleted file mode 100644
--- a/src/old.ts
+++ /dev/null
@@ -1,2 +0,0 @@
-gone
-gone
diff --git a/src/util.ts b/src/util.ts
--- a/src/util.ts
+++ b/src/util.ts
@@ -9,2 +9,3 @@
 ctx
+added
 ctx
`;

describe('diffCoverage', () => {
  it('LCOV を読み、同じファイルの記録は足す。パスの \\ と ./ をそろえる', () => {
    const l = parseLcov(lcovText);
    expect([...l.keys()]).toEqual(['/home/ci/repo/src/price.ts', 'src/util.ts']);
    expect(l.get('/home/ci/repo/src/price.ts')!.get(3)).toBe(1);
    expect(() => parseLcov('DA:1,1')).toThrow(CoverageError);
  });
  it('diff から変更後の行番号を拾う（削除したファイル・文脈行・改行なしの印を扱う）', () => {
    const d = parseDiff(diffText);
    expect(Object.fromEntries([...d].map(([k, v]) => [k, [...v]]))).toEqual({
      'src/price.ts': [3, 4, 5, 7],
      'README.md': [1],
      'src/util.ts': [10],
    });
  });
  it('実行対象の変更行だけを数え、絶対パスの LCOV と末尾一致で対応づける', () => {
    const r = diffCoverage(parseLcov(lcovText), parseDiff(diffText), {
      threshold: 50,
    });
    expect(r.files).toEqual([
      {
        file: 'src/price.ts',
        changed: 3,
        covered: 2,
        uncoveredLines: [4],
        percent: 66.7,
      }, // 5 行目（コメント）は DA が無いので数えない
      {
        file: 'src/util.ts',
        changed: 1,
        covered: 0,
        uncoveredLines: [10],
        percent: 0,
      },
    ]);
    expect(r).toMatchObject({
      changed: 4,
      covered: 2,
      percent: 50,
      pass: true,
      notInLcov: ['README.md'],
    });
    expect(diffCoverage(parseLcov(lcovText), parseDiff(diffText), { threshold: 80 }).pass).toBe(false);
  });
  it('include / exclude で絞る。実行対象の行が無ければ合格（null）', () => {
    const r = diffCoverage(parseLcov(lcovText), parseDiff(diffText), {
      include: /^src\//,
      exclude: /util/,
    });
    expect(r.files.map((f) => f.file)).toEqual(['src/price.ts']);
    expect(r.notInLcov).toEqual([]);
    const none = diffCoverage(parseLcov(lcovText), parseDiff(diffText), {
      include: /\.md$/,
    });
    expect(none).toMatchObject({ percent: null, pass: true });
  });
  it('ranges と formatReport', () => {
    expect(ranges([1, 2, 3, 5, 7, 8])).toBe('1-3, 5, 7-8');
    const md = formatReport(diffCoverage(parseLcov(lcovText), parseDiff(diffText), { threshold: 80 }));
    expect(md).toContain('**50%**（2 / 4 行、基準 80%） ❌');
    expect(md).toContain('| src/price.ts | 66.7% | 4 |');
    expect(md).toContain('計測対象外: README.md');
  });
  it('"+++ " や "--- " で始まる変更行をファイルの見出しと取り違えない', () => {
    const d = parseDiff('diff --git a/a.md b/a.md\n--- a/a.md\n+++ b/a.md\n@@ -1,2 +1,2 @@\n--- old rule\n+++ new rule\n keep\n');
    expect([...d.get('a.md')!]).toEqual([1]);
    expect(d.size).toBe(1);
  });
  it('読めない hunk は止める', () => {
    expect(() => parseDiff('+++ b/a.ts\n@@ broken @@')).toThrow(/hunk/);
  });
});
