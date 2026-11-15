// テキストの差分（Myers 法による最小の編集）・unified diff の生成と適用・語 / 文字単位の差分。

export type DiffOp<T = string> = { type: 'equal' | 'delete' | 'insert'; items: T[] };

/** a を b にする最小の編集列（Myers の O(ND) 法）。比較の計算量が大きすぎる場合（編集距離 > maxCost）は、残りを「全部削除 + 全部挿入」にする（最小ではなくなる）。 */
export const diffSequences = <T,>(a: T[], b: T[], { equals = (x: T, y: T) => x === y, maxCost = 3000 }: { equals?: (x: T, y: T) => boolean; maxCost?: number } = {}): DiffOp<T>[] => {
  let start = 0;
  while (start < a.length && start < b.length && equals(a[start]!, b[start]!)) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && equals(a[endA - 1]!, b[endB - 1]!)) {
    endA--;
    endB--;
  }
  const out: DiffOp<T>[] = [];
  const push = (type: DiffOp<T>['type'], item: T) => {
    const last = out[out.length - 1];
    if (last && last.type === type) last.items.push(item);
    else out.push({ type, items: [item] });
  };
  for (let i = 0; i < start; i++) push('equal', a[i]!);
  const n = endA - start;
  const m = endB - start;
  if (n === 0) for (let j = 0; j < m; j++) push('insert', b[start + j]!);
  else if (m === 0) for (let i = 0; i < n; i++) push('delete', a[start + i]!);
  else {
    const max = Math.min(n + m, maxCost);
    const offset = max + 1;
    let v = new Int32Array(2 * max + 3);
    const trace: Int32Array[] = [];
    let found = -1;
    search: for (let d = 0; d <= max; d++) {
      trace.push(v.slice());
      for (let k = -d; k <= d; k += 2) {
        let x = k === -d || (k !== d && v[offset + k - 1]! < v[offset + k + 1]!) ? v[offset + k + 1]! : v[offset + k - 1]! + 1;
        let y = x - k;
        while (x < n && y < m && equals(a[start + x]!, b[start + y]!)) {
          x++;
          y++;
        }
        v[offset + k] = x;
        if (x >= n && y >= m) {
          found = d;
          break search;
        }
      }
    }
    if (found < 0) {
      // 打ち切り: 残りは全部入れ替える
      for (let i = 0; i < n; i++) push('delete', a[start + i]!);
      for (let j = 0; j < m; j++) push('insert', b[start + j]!);
    } else {
      // 後ろからたどって編集列を作る
      const rev: ['equal' | 'delete' | 'insert', number][] = [];
      let x = n;
      let y = m;
      for (let d = found; d >= 0; d--) {
        const k = x - y;
        let prevX = 0;
        let prevY = 0;
        if (d > 0) {
          const vv = trace[d]!; // d 回目の探索を始める前の状態
          const prevK = k === -d || (k !== d && vv[offset + k - 1]! < vv[offset + k + 1]!) ? k + 1 : k - 1;
          prevX = vv[offset + prevK]!;
          prevY = prevX - prevK;
        }
        while (x > prevX && y > prevY) {
          rev.push(['equal', x - 1]);
          x--;
          y--;
        }
        if (d > 0) rev.push(x === prevX ? ['insert', prevY] : ['delete', prevX]);
        x = prevX;
        y = prevY;
      }
      for (const [type, idx] of rev.reverse()) push(type, type === 'insert' ? b[start + idx]! : a[start + idx]!);
    }
    v = new Int32Array(0);
  }
  for (let i = endA; i < a.length; i++) push('equal', a[i]!);
  return out;
};

// ---------------------------------------------------------------- 行の差分と unified diff
interface Lines {
  lines: string[];
  /** 最後の行に改行がない。 */
  noEol: boolean;
}
const splitLines = (text: string): Lines => {
  if (text === '') return { lines: [], noEol: false };
  const noEol = !text.endsWith('\n');
  const body = noEol ? text : text.slice(0, -1);
  return { lines: body.split('\n'), noEol };
};
export interface UnifiedOptions {
  oldName?: string;
  newName?: string;
  /** 前後の文脈の行数（既定 3）。 */
  context?: number;
  maxCost?: number;
}
/** GNU diff -u と同じ形式の差分（ヘッダーは「--- 名前」「+++ 名前」。最後に改行がないファイルは「\ No newline at end of file」）。差がなければ空文字。 */
export const unifiedDiff = (oldText: string, newText: string, { oldName = 'a', newName = 'b', context = 3, maxCost }: UnifiedOptions = {}): string => {
  const A = splitLines(oldText);
  const B = splitLines(newText);
  // 最後の行の「改行の有無」の違いは、行そのものの違いとして扱う
  const ka = A.lines.map((l, i) => (A.noEol && i === A.lines.length - 1 ? l + '\u0000noeol' : l));
  const kb = B.lines.map((l, i) => (B.noEol && i === B.lines.length - 1 ? l + '\u0000noeol' : l));
  const ops = diffSequences(ka, kb, { maxCost });
  if (ops.every((o) => o.type === 'equal')) return '';
  type Row = { t: ' ' | '-' | '+'; s: string; a: number; b: number };
  const rows: Row[] = [];
  let ai = 1;
  let bi = 1;
  for (const op of ops) for (const s of op.items) {
    if (op.type === 'equal') rows.push({ t: ' ', s, a: ai++, b: bi++ });
    else if (op.type === 'delete') rows.push({ t: '-', s, a: ai++, b: bi });
    else rows.push({ t: '+', s, a: ai, b: bi++ });
  }
  const changed = rows.flatMap((r, i) => (r.t === ' ' ? [] : [i]));
  const hunks: [number, number][] = [];
  for (const i of changed) {
    const from = Math.max(0, i - context);
    const to = Math.min(rows.length - 1, i + context);
    const last = hunks[hunks.length - 1];
    if (last && from <= last[1] + 1) last[1] = Math.max(last[1], to);
    else hunks.push([from, to]);
  }
  const range = (start: number, count: number) => (count === 1 ? `${start}` : `${count === 0 ? start - 1 : start},${count}`);
  const out = [`--- ${oldName}`, `+++ ${newName}`];
  for (const [from, to] of hunks) {
    const slice = rows.slice(from, to + 1);
    const oldCount = slice.filter((r) => r.t !== '+').length;
    const newCount = slice.filter((r) => r.t !== '-').length;
    const oldStart = slice.find((r) => r.t !== '+')?.a ?? slice[0]!.a;
    const newStart = slice.find((r) => r.t !== '-')?.b ?? slice[0]!.b;
    out.push(`@@ -${range(oldStart, oldCount)} +${range(newStart, newCount)} @@`);
    for (const r of slice) {
      const noeol = r.s.endsWith('\u0000noeol');
      out.push(r.t + (noeol ? r.s.slice(0, -6) : r.s));
      if (noeol) out.push('\\ No newline at end of file');
    }
  }
  return out.join('\n') + '\n';
};

export class PatchApplyError extends Error {
  constructor(message: string, readonly hunk?: number) {
    super(hunk === undefined ? message : `ハンク ${hunk}: ${message}`);
    this.name = 'PatchApplyError';
  }
}
interface Hunk {
  oldStart: number;
  oldCount: number;
  newCount: number;
  lines: { t: ' ' | '-' | '+'; s: string; noEol: boolean }[];
}
export const parseUnifiedDiff = (patch: string): Hunk[] => {
  const lines = patch.split('\n');
  if (lines.at(-1) === '') lines.pop();
  const hunks: Hunk[] = [];
  let cur: Hunk | null = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    const h = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
    if (h) {
      cur = { oldStart: +h[1]!, oldCount: h[2] === undefined ? 1 : +h[2], newCount: h[4] === undefined ? 1 : +h[4], lines: [] };
      hunks.push(cur);
    } else if (cur && l.startsWith('\\')) {
      const last = cur.lines.at(-1);
      if (last) last.noEol = true;
    } else if (cur && (l[0] === ' ' || l[0] === '-' || l[0] === '+')) cur.lines.push({ t: l[0] as ' ' | '-' | '+', s: l.slice(1), noEol: false });
    else if (cur && l === '') cur.lines.push({ t: ' ', s: '', noEol: false }); // 末尾の空白が削られた空の文脈行
    else if (cur) throw new PatchApplyError(`解釈できない行です: ${JSON.stringify(l.slice(0, 40))}`, hunks.length);
  }
  for (const [i, hk] of hunks.entries()) {
    const o = hk.lines.filter((x) => x.t !== '+').length;
    const n = hk.lines.filter((x) => x.t !== '-').length;
    if (o !== hk.oldCount || n !== hk.newCount) throw new PatchApplyError(`行数がヘッダーと合いません（-${o} +${n}、ヘッダー -${hk.oldCount} +${hk.newCount}）`, i + 1);
  }
  return hunks;
};
/**
 * unified diff を適用する。文脈と削除する行が一致しなければ、位置を ±maxOffset 行だけずらして探し、見つからなければ PatchApplyError（何も変更しない）。
 * 戻り値は新しいテキスト（元のテキストの改行の有無は、パッチの「\ No newline」に従う）。
 */
export const applyUnifiedDiff = (text: string, patch: string, { maxOffset = 50 }: { maxOffset?: number } = {}): string => {
  const hunks = parseUnifiedDiff(patch);
  const src = splitLines(text);
  let lines = src.lines.slice();
  let noEol = src.noEol;
  let shift = 0;
  hunks.forEach((hk, hi) => {
    const oldLines = hk.lines.filter((x) => x.t !== '+').map((x) => x.s);
    const newLines = hk.lines.filter((x) => x.t !== '-');
    const expected = hk.oldCount === 0 ? hk.oldStart : hk.oldStart - 1; // 0 始まりの位置
    const matchAt = (pos: number) => pos >= 0 && pos + oldLines.length <= lines.length && oldLines.every((s, i) => lines[pos + i] === s);
    let pos = -1;
    for (let d = 0; d <= maxOffset && pos < 0; d++) for (const cand of d === 0 ? [expected + shift] : [expected + shift - d, expected + shift + d]) if (matchAt(cand)) { pos = cand; break; }
    if (pos < 0) throw new PatchApplyError('文脈が一致する場所が見つかりません', hi + 1);
    const reachesEnd = pos + oldLines.length === lines.length; // この変更が、置き換え前の最後の行まで届いている
    lines = [...lines.slice(0, pos), ...newLines.map((x) => x.s), ...lines.slice(pos + oldLines.length)];
    shift += newLines.length - oldLines.length;
    if (reachesEnd) noEol = newLines.length > 0 ? newLines[newLines.length - 1]!.noEol : false; // 最後の行の「改行なし」は、パッチの \ No newline に従う
  });
  return lines.length === 0 ? '' : lines.join('\n') + (noEol ? '' : '\n');
};

// ---------------------------------------------------------------- 画面表示向けの差分
/** 語（空白・記号・日本語の 1 文字ずつ）に分けて差分を取る。変更箇所の強調表示向け。 */
export const diffWords = (a: string, b: string): DiffOp[] => {
  const tok = (s: string) => s.match(/[A-Za-z0-9_]+|\s+|[぀-ヿ一-鿿]|[^\sA-Za-z0-9_぀-ヿ一-鿿]/gu) ?? [];
  return diffSequences(tok(a), tok(b));
};
/** 1 文字（コードポイント）ずつの差分。 */
export const diffChars = (a: string, b: string): DiffOp[] => diffSequences(Array.from(a), Array.from(b));
/** 行の差分（行の配列ではなくテキストを渡す）。 */
export const diffLines = (a: string, b: string): DiffOp[] => diffSequences(splitLines(a).lines, splitLines(b).lines);
/** HTML に埋め込める、削除・挿入を <del> / <ins> で示した文字列（すべてエスケープ済み）。 */
export const renderInlineHtml = (ops: DiffOp[]): string => {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  return ops.map((o) => (o.type === 'equal' ? esc(o.items.join('')) : o.type === 'delete' ? `<del>${esc(o.items.join(''))}</del>` : `<ins>${esc(o.items.join(''))}</ins>`)).join('');
};
