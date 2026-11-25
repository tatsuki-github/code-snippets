// テストの比較を「意味のある違い」だけにする深い比較。集計・金額計算・機械学習の出力・順不同の API 応答のテスト向け。
// - 数値は許容誤差（絶対・相対）つきで比べる。NaN 同士は等しい
// - 順序を問わない配列（パスのパターンで指定）は、要素を対応づけてから比べる
// - 比べないパス（updatedAt・id など）を指定できる
// - 違いは JSON のパスつきで全部返す（最初の 1 件で止めない）

export type Path = string; // $.items[0].price
export type Difference = {
  path: Path;
  kind: 'value' | 'type' | 'missing' | 'extra' | 'length';
  expected?: unknown;
  actual?: unknown;
};

export type ApproxOptions = {
  /** 絶対誤差（既定 1e-9） */
  abs?: number;
  /** 相対誤差（既定 1e-9）。|a-b| <= max(abs, rel * max(|a|,|b|)) なら等しい */
  rel?: number;
  /** パスごとの誤差（'$.total' や '$.rows[*].score' の形） */
  tolerance?: Record<string, { abs?: number; rel?: number }>;
  /** 順序を問わない配列のパス */
  unordered?: string[];
  /** 比べないパス・キー名（'$.meta.requestId' / '[*].updatedAt' / 'id'） */
  ignore?: string[];
  /** 期待に無い項目が実際にあっても違いとしない */
  allowExtra?: boolean;
  /** 返す違いの上限 */
  limit?: number;
};

const typeOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : v instanceof Date ? 'date' : typeof v);

/** パターン: $ から始まる完全一致（[*] は任意の添字、.* は任意のキー）。$ で始まらなければ末尾一致 */
const compilePath = (p: string) => {
  let re = '';
  for (let i = 0; i < p.length;) {
    if (p.startsWith('[*]', i)) ((re += '\\[\\d+\\]'), (i += 3));
    else if (p.startsWith('.*', i)) ((re += '\\.[^.\\[]+'), (i += 2));
    else re += p[i++]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  if (p.startsWith('$')) return new RegExp(`^${re}$`);
  return new RegExp(`${/^[.[]/.test(p) ? '' : '\\.'}${re}$`);
};

export function diffApprox(expected: unknown, actual: unknown, opts: ApproxOptions = {}): Difference[] {
  const out: Difference[] = [];
  const limit = opts.limit ?? 100;
  const ignore = (opts.ignore ?? []).map(compilePath);
  const unordered = (opts.unordered ?? []).map(compilePath);
  const tol = Object.entries(opts.tolerance ?? {}).map(([p, t]) => [compilePath(p), t] as const);
  const push = (d: Difference) => {
    if (out.length < limit) out.push(d);
  };

  const numEq = (a: number, b: number, path: string) => {
    if (Number.isNaN(a) && Number.isNaN(b)) return true;
    if (a === b) return true;
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    const t = tol.find(([re]) => re.test(path))?.[1];
    const abs = t?.abs ?? opts.abs ?? 1e-9,
      rel = t?.rel ?? opts.rel ?? 1e-9;
    return Math.abs(a - b) <= Math.max(abs, rel * Math.max(Math.abs(a), Math.abs(b)));
  };

  const walk = (e: unknown, a: unknown, path: string, sink: (d: Difference) => void) => {
    if (ignore.some((re) => re.test(path))) return;
    const te = typeOf(e),
      ta = typeOf(a);
    if (te !== ta) return sink({ path, kind: 'type', expected: e, actual: a });
    if (te === 'number') {
      if (!numEq(e as number, a as number, path)) sink({ path, kind: 'value', expected: e, actual: a });
      return;
    }
    if (te === 'date') {
      if ((e as Date).getTime() !== (a as Date).getTime()) sink({ path, kind: 'value', expected: e, actual: a });
      return;
    }
    if (te === 'array') {
      const ea = e as unknown[],
        aa = a as unknown[];
      if (unordered.some((re) => re.test(path))) return matchUnordered(ea, aa, path, sink);
      if (ea.length !== aa.length) sink({ path, kind: 'length', expected: ea.length, actual: aa.length });
      for (let i = 0; i < Math.max(ea.length, aa.length); i++) {
        const p = `${path}[${i}]`;
        if (i >= aa.length) sink({ path: p, kind: 'missing', expected: ea[i] });
        else if (i >= ea.length) sink({ path: p, kind: 'extra', actual: aa[i] });
        else walk(ea[i], aa[i], p, sink);
      }
      return;
    }
    if (te === 'object') {
      const eo = e as Record<string, unknown>,
        ao = a as Record<string, unknown>;
      for (const k of Object.keys(eo)) {
        const p = `${path}.${k}`;
        if (ignore.some((re) => re.test(p))) continue;
        if (!(k in ao)) {
          if (eo[k] !== undefined) sink({ path: p, kind: 'missing', expected: eo[k] });
        } else walk(eo[k], ao[k], p, sink);
      }
      if (!opts.allowExtra)
        for (const k of Object.keys(ao)) {
          const p = `${path}.${k}`;
          if (!(k in eo) && ao[k] !== undefined && !ignore.some((re) => re.test(p))) sink({ path: p, kind: 'extra', actual: ao[k] });
        }
      return;
    }
    if (!Object.is(e, a)) sink({ path, kind: 'value', expected: e, actual: a });
  };

  // 順不同: 期待の各要素に、違いが 0 の実際の要素を先に割り当て、残りは違いが少ない順に対応づける
  const matchUnordered = (ea: unknown[], aa: unknown[], path: string, sink: (d: Difference) => void) => {
    const cost = ea.map((e, i) =>
      aa.map((a) => {
        const ds: Difference[] = [];
        walk(e, a, `${path}[${i}]`, (d) => ds.push(d));
        return ds;
      }),
    );
    const usedA = new Set<number>();
    const pair = new Map<number, number>();
    for (let i = 0; i < ea.length; i++) {
      const j = aa.findIndex((_, j) => !usedA.has(j) && cost[i]![j]!.length === 0);
      if (j >= 0) (pair.set(i, j), usedA.add(j));
    }
    const rest = ea.map((_, i) => i).filter((i) => !pair.has(i));
    for (const i of rest) {
      let best = -1;
      for (let j = 0; j < aa.length; j++) if (!usedA.has(j) && (best < 0 || cost[i]![j]!.length < cost[i]![best]!.length)) best = j;
      if (best < 0) sink({ path: `${path}[${i}]`, kind: 'missing', expected: ea[i] });
      else {
        pair.set(i, best);
        usedA.add(best);
        for (const d of cost[i]![best]!) sink(d);
      }
    }
    for (let j = 0; j < aa.length; j++) if (!usedA.has(j)) sink({ path: `${path}[?]`, kind: 'extra', actual: aa[j] });
  };

  walk(expected, actual, '$', push);
  return out;
}

export class ApproxError extends Error {
  constructor(readonly differences: Difference[]) {
    super(`値が一致しません（${differences.length} 件）\n` + differences.map(format).join('\n'));
  }
}

const show = (v: unknown) => {
  if (v instanceof Date) return v.toISOString();
  const s = typeof v === 'number' && !Number.isFinite(v) ? String(v) : JSON.stringify(v);
  return s === undefined ? String(v) : s.length > 80 ? s.slice(0, 77) + '...' : s;
};
const format = (d: Difference) =>
  d.kind === 'missing'
    ? `  ${d.path}: 無い（期待 ${show(d.expected)}）`
    : d.kind === 'extra'
      ? `  ${d.path}: 余分（実際 ${show(d.actual)}）`
      : d.kind === 'length'
        ? `  ${d.path}: 件数 期待 ${d.expected} / 実際 ${d.actual}`
        : `  ${d.path}: 期待 ${show(d.expected)} / 実際 ${show(d.actual)}${d.kind === 'type' ? '（型が違う）' : typeof d.expected === 'number' && typeof d.actual === 'number' ? `（差 ${show(Math.abs(d.expected - d.actual))}）` : ''}`;

export function assertApprox(expected: unknown, actual: unknown, opts?: ApproxOptions) {
  const d = diffApprox(expected, actual, opts);
  if (d.length) throw new ApproxError(d);
}
