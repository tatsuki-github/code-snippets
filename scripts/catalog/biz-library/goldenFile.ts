// ゴールデンファイル（期待する出力をファイルに置いて比べる）テスト。帳票の HTML・CSV・生成したコード・CLI の出力向け。
// - 期待ファイルが無ければ作る（CI では作らずに失敗させる: allowCreate=false）
// - UPDATE_GOLDEN=1 で期待ファイルを今の出力で上書きする
// - 改行コード（CRLF / LF）と末尾の改行の有無は比べない。違いは行単位の差分（前後 3 行つき）で示す

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export type GoldenResult = { status: 'match' | 'created' | 'updated'; path: string } | { status: 'mismatch' | 'missing'; path: string; diff: string };

export type GoldenOptions = {
  /** 既定: 環境変数 UPDATE_GOLDEN が 1 / true */
  update?: boolean;
  /** 期待ファイルが無いときに作るか（既定: CI 環境変数が無いとき true） */
  allowCreate?: boolean;
  /** 比べる前に両方へかける整形（日時の置き換えなど） */
  normalize?: (text: string) => string;
  context?: number;
};

const env = (k: string) => (typeof process !== 'undefined' ? process.env[k] : undefined);
const canon = (s: string) => s.replace(/\r\n?/g, '\n').replace(/\n+$/, '') + '\n';

export function compareGolden(path: string, actual: string, opts: GoldenOptions = {}): GoldenResult {
  const update = opts.update ?? /^(1|true)$/i.test(env('UPDATE_GOLDEN') ?? '');
  const allowCreate = opts.allowCreate ?? !env('CI');
  const norm = (s: string) => canon(opts.normalize ? opts.normalize(s) : s);
  const got = norm(actual);
  if (!existsSync(path)) {
    if (!allowCreate && !update)
      return {
        status: 'missing',
        path,
        diff: `期待ファイルがありません: ${path}（手元で作ってコミットするか、UPDATE_GOLDEN=1 で作る）`,
      };
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, got);
    return { status: 'created', path };
  }
  const want = norm(readFileSync(path, 'utf8'));
  if (want === got) return { status: 'match', path };
  if (update) {
    writeFileSync(path, got);
    return { status: 'updated', path };
  }
  return {
    status: 'mismatch',
    path,
    diff: lineDiff(want, got, opts.context ?? 3),
  };
}

export class GoldenMismatchError extends Error {}

/** 一致しなければ差分つきで投げる */
export function assertGolden(path: string, actual: string, opts: GoldenOptions = {}) {
  const r = compareGolden(path, actual, opts);
  if (r.status === 'mismatch') throw new GoldenMismatchError(`ゴールデンファイルと違います: ${path}\n（意図した変更なら UPDATE_GOLDEN=1 で更新）\n${r.diff}`);
  if (r.status === 'missing') throw new GoldenMismatchError(r.diff);
  return r;
}

type Op = { kind: ' ' | '-' | '+'; text: string; a: number; b: number };

/** 行単位の差分（期待 = -、実際 = +）。長いファイルは共通の先頭・末尾を除いてから LCS をとる */
export function lineDiff(expected: string, actual: string, context = 3): string {
  const a = expected.replace(/\n$/, '').split('\n');
  const b = actual.replace(/\n$/, '').split('\n');
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const am = a.slice(pre, a.length - suf),
    bm = b.slice(pre, b.length - suf);
  const ops: Op[] = a.slice(0, pre).map((t, i) => ({ kind: ' ', text: t, a: i, b: i }));
  if (am.length * bm.length > 4_000_000) {
    // 大きすぎる: 中央をまとめて置き換えとして出す
    am.forEach((t, i) => ops.push({ kind: '-', text: t, a: pre + i, b: pre }));
    bm.forEach((t, i) => ops.push({ kind: '+', text: t, a: pre + am.length, b: pre + i }));
  } else {
    const n = am.length,
      m = bm.length;
    const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i]![j] = am[i] === bm[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
    let i = 0,
      j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && am[i] === bm[j]) ops.push({ kind: ' ', text: am[i]!, a: pre + i++, b: pre + j++ });
      // 同点なら削除を先に出す（unified diff の慣習: - の後に +）
      else if (i < n && (j === m || L[i + 1]![j]! >= L[i]![j + 1]!)) ops.push({ kind: '-', text: am[i]!, a: pre + i++, b: pre + j });
      else ops.push({ kind: '+', text: bm[j]!, a: pre + i, b: pre + j++ });
    }
  }
  a.slice(a.length - suf).forEach((t, k) =>
    ops.push({
      kind: ' ',
      text: t,
      a: a.length - suf + k,
      b: b.length - suf + k,
    }),
  );

  // 変更の周り context 行だけを残して塊にする
  const keep = new Array(ops.length).fill(false);
  ops.forEach((o, k) => {
    if (o.kind === ' ') return;
    for (let x = Math.max(0, k - context); x <= Math.min(ops.length - 1, k + context); x++) keep[x] = true;
  });
  const out: string[] = ['--- 期待', '+++ 実際'];
  for (let k = 0; k < ops.length;) {
    if (!keep[k]) {
      k++;
      continue;
    }
    let e = k;
    while (e < ops.length && keep[e]) e++;
    const hunk = ops.slice(k, e);
    const aStart = hunk[0]!.a + 1,
      bStart = hunk[0]!.b + 1;
    const aLen = hunk.filter((o) => o.kind !== '+').length,
      bLen = hunk.filter((o) => o.kind !== '-').length;
    out.push(`@@ -${aStart},${aLen} +${bStart},${bLen} @@`, ...hunk.map((o) => o.kind + o.text));
    k = e;
  }
  return out.join('\n');
}
