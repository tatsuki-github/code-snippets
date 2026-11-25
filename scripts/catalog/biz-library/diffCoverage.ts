// 変更した行のカバレッジ（diff coverage）。プルリクエストで足した・変えた行のうち、テストで実行された割合を出して判定する。
// 全体のカバレッジは古いコードに引きずられるので、「新しく書いた行はテストする」を CI で守るのに使う。
// - LCOV（vitest / jest / c8 / istanbul / pytest-cov の lcov 出力）の DA 行を読む
// - `git diff -U0 origin/main...HEAD` の unified diff から、変更後の行番号を拾う
// - 実行対象にならない行（コメント・空行・型だけの行。LCOV に DA が無い行）は数えない

export type LineHits = Map<number, number>;
export type Lcov = Map<string, LineHits>;

export class CoverageError extends Error {}

/** LCOV を読む。同じファイルが複数回出たら実行回数を足す */
export function parseLcov(text: string): Lcov {
  const out: Lcov = new Map();
  let cur: LineHits | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('SF:')) {
      const file = normPath(line.slice(3));
      cur = out.get(file) ?? new Map();
      out.set(file, cur);
    } else if (line.startsWith('DA:')) {
      if (!cur) throw new CoverageError('LCOV: SF より前に DA がある');
      const [n, hits] = line.slice(3).split(',');
      const ln = Number(n),
        h = Number(hits);
      if (!Number.isInteger(ln) || !Number.isFinite(h)) throw new CoverageError(`LCOV: 読めない行 "${line}"`);
      cur.set(ln, (cur.get(ln) ?? 0) + h);
    } else if (line === 'end_of_record') cur = null;
  }
  return out;
}

/** unified diff から、変更後のファイルごとの追加・変更行番号 */
export function parseDiff(diff: string): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>();
  let file: string | null = null;
  let newLine = 0;
  // hunk の残りの行数（"+++ x" で始まる追加行をファイルの見出しと取り違えないように数える）
  let oldLeft = 0,
    newLeft = 0;
  for (const line of diff.split(/\r?\n/)) {
    if (oldLeft > 0 || newLeft > 0) {
      if (line.startsWith('+')) {
        if (file) {
          let set = out.get(file);
          if (!set) out.set(file, (set = new Set()));
          set.add(newLine);
        }
        newLine++;
        newLeft--;
      } else if (line.startsWith('-')) oldLeft--;
      else if (line.startsWith(' ') || line === '') {
        newLine++;
        oldLeft--;
        newLeft--;
      }
      continue;
    }
    if (line.startsWith('diff --git ')) {
      file = null;
    } else if (line.startsWith('+++ ')) {
      const p = line.slice(4).replace(/\t.*$/, '');
      file = p === '/dev/null' ? null : normPath(p.replace(/^b\//, ''));
    } else if (line.startsWith('@@')) {
      const m = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (!m) throw new CoverageError(`diff: 読めない hunk "${line}"`);
      oldLeft = m[1] === undefined ? 1 : Number(m[1]);
      newLine = Number(m[2]);
      newLeft = m[3] === undefined ? 1 : Number(m[3]);
    }
    // hunk の外の '\ No newline at end of file' などは読み飛ばす
  }
  return out;
}

const normPath = (p: string) => p.replace(/\\/g, '/').replace(/^\.\//, '');

export type FileReport = {
  file: string;
  changed: number;
  covered: number;
  uncoveredLines: number[];
  percent: number | null;
};
export type DiffCoverageReport = {
  files: FileReport[];
  changed: number;
  covered: number;
  percent: number | null;
  pass: boolean;
  threshold: number;
  notInLcov: string[];
};

/**
 * lcov のパスは絶対パスのことが多いので、diff 側のパス（リポジトリ相対）と末尾一致で対応づける。
 * include / exclude（正規表現）で対象のファイルを絞る（テストファイル自体・生成物を除くなど）。
 */
export function diffCoverage(lcov: Lcov, changed: Map<string, Set<number>>, opts: { threshold?: number; include?: RegExp; exclude?: RegExp } = {}): DiffCoverageReport {
  const threshold = opts.threshold ?? 80;
  const lcovFiles = [...lcov.keys()];
  const find = (f: string) => lcov.get(f) ?? lcov.get(lcovFiles.find((k) => k === f || k.endsWith('/' + f)) ?? '');
  const files: FileReport[] = [];
  const notInLcov: string[] = [];
  for (const [file, lines] of [...changed].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (opts.include && !opts.include.test(file)) continue;
    if (opts.exclude?.test(file)) continue;
    const hits = find(file);
    if (!hits) {
      notInLcov.push(file);
      continue;
    }
    const exec = [...lines].filter((l) => hits.has(l)).sort((a, b) => a - b);
    const uncoveredLines = exec.filter((l) => hits.get(l) === 0);
    if (!exec.length) continue;
    files.push({
      file,
      changed: exec.length,
      covered: exec.length - uncoveredLines.length,
      uncoveredLines,
      percent: round(((exec.length - uncoveredLines.length) / exec.length) * 100),
    });
  }
  const total = files.reduce((n, f) => n + f.changed, 0);
  const covered = files.reduce((n, f) => n + f.covered, 0);
  const percent = total ? round((covered / total) * 100) : null;
  return {
    files,
    changed: total,
    covered,
    percent,
    pass: percent === null || percent >= threshold,
    threshold,
    notInLcov,
  };
}

const round = (x: number) => Math.round(x * 10) / 10;

/** 連続した行番号を範囲にまとめる（12-15, 20） */
export const ranges = (lines: number[]) => {
  const out: string[] = [];
  for (let i = 0; i < lines.length;) {
    let j = i;
    while (j + 1 < lines.length && lines[j + 1] === lines[j]! + 1) j++;
    out.push(i === j ? `${lines[i]}` : `${lines[i]}-${lines[j]}`);
    i = j + 1;
  }
  return out.join(', ');
};

/** プルリクエストのコメント・CI のログ向けの Markdown */
export function formatReport(r: DiffCoverageReport) {
  const head =
    r.percent === null
      ? '変更した行に実行対象の行はありません。'
      : `変更した行のカバレッジ: **${r.percent}%**（${r.covered} / ${r.changed} 行、基準 ${r.threshold}%）${r.pass ? ' ✅' : ' ❌'}`;
  const rows = r.files.filter((f) => f.uncoveredLines.length).map((f) => `| ${f.file} | ${f.percent}% | ${ranges(f.uncoveredLines)} |`);
  const table = rows.length ? ['', '| ファイル | 割合 | 実行されていない行 |', '|---|---|---|', ...rows] : [];
  const missing = r.notInLcov.length ? ['', `カバレッジの計測対象外: ${r.notInLcov.join(', ')}`] : [];
  return [head, ...table, ...missing].join('\n');
}
