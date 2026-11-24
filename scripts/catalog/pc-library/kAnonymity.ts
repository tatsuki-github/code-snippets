/**
 * 匿名加工の確認（k-匿名性・l-多様性）と一般化: 統計・研究・外部委託へ渡すデータで、個人が特定されにくいかを調べる。
 *
 * - 準識別子（年齢・性別・郵便番号・職業など、組み合わせると個人が絞れる列）が同じ行のまとまり（同値クラス）を作り、
 *   最小の大きさ k と、k 未満のまとまり（危険な行）を返す
 * - l-多様性: まとまりの中の機微な値（病名・年収帯など）の種類が l 以上か。全員が同じ病名なら k が大きくても分かってしまう
 * - 一般化の部品: 年齢の幅（5 歳刻み・上限でまとめる）・郵便番号の上位桁・日付を年月に・数値の幅・少数のカテゴリを「その他」に
 * - anonymize: 一般化を順に強めて（段階の小さい順）、目標の k を満たす最も弱い組み合わせを探す。どうしても満たせない行は削除（抑制）の候補にする
 * - 注意: k-匿名性だけでは安全とは言えない（外部のデータとの照合など）。個人情報保護法の匿名加工情報・仮名加工情報の基準は別に確認する
 */

export type Row = Record<string, string | number | null>;

export interface ClassInfo {
  key: string;
  values: Record<string, string>;
  size: number;
  /** 機微な列の値の種類 */
  sensitiveDistinct?: number;
}

const keyOf = (row: Row, qi: string[]) => JSON.stringify(qi.map((c) => (row[c] === null || row[c] === undefined ? null : String(row[c]))));

export function equivalenceClasses(rows: Row[], quasiIdentifiers: string[], sensitive?: string): ClassInfo[] {
  const m = new Map<string, { size: number; values: Record<string, string>; s: Set<string> }>();
  for (const r of rows) {
    const k = keyOf(r, quasiIdentifiers);
    let c = m.get(k);
    if (!c) m.set(k, (c = { size: 0, values: Object.fromEntries(quasiIdentifiers.map((q) => [q, String(r[q] ?? '')])), s: new Set() }));
    c.size++;
    if (sensitive) c.s.add(String(r[sensitive] ?? ''));
  }
  return [...m].map(([key, c]) => ({ key, values: c.values, size: c.size, ...(sensitive ? { sensitiveDistinct: c.s.size } : {}) })).sort((a, b) => a.size - b.size || (a.key < b.key ? -1 : 1));
}

export interface Assessment {
  rows: number;
  k: number;
  l?: number;
  classes: number;
  /** k 未満のまとまりにいる行の数 */
  atRiskRows: number;
  atRisk: ClassInfo[];
}

export function assess(rows: Row[], quasiIdentifiers: string[], { k = 5, l, sensitive }: { k?: number; l?: number; sensitive?: string } = {}): Assessment {
  const classes = equivalenceClasses(rows, quasiIdentifiers, sensitive);
  const atRisk = classes.filter((c) => c.size < k || (l !== undefined && sensitive !== undefined && (c.sensitiveDistinct ?? 0) < l));
  return {
    rows: rows.length,
    k: classes.length ? classes[0]!.size : 0,
    ...(sensitive ? { l: classes.length ? Math.min(...classes.map((c) => c.sensitiveDistinct ?? 0)) : 0 } : {}),
    classes: classes.length,
    atRiskRows: atRisk.reduce((n, c) => n + c.size, 0),
    atRisk,
  };
}

// ---- 一般化の部品（値 → 粗い値） ----

/** 年齢を幅でまとめる（"30-34"）。cap 以上は "cap+"（高齢の少数の人を守る） */
export const ageBand = (width: number, cap = 90) => (v: unknown) => {
  const n = Number(v);
  if (v === null || v === '' || !Number.isFinite(n)) return '*';
  if (n >= cap) return `${cap}+`;
  const lo = Math.floor(n / width) * width;
  return width === 1 ? String(lo) : `${lo}-${lo + width - 1}`;
};

/** 郵便番号の先頭 digits 桁だけ残す（"1000001" → "100****"） */
export const zipPrefix = (digits: number) => (v: unknown) => {
  const s = String(v ?? '').replace(/[^0-9]/g, '');
  return s.length < digits ? '*' : s.slice(0, digits) + '*'.repeat(Math.max(0, 7 - digits));
};

/** 日付を粒度でまとめる（"2026-11-24" → "2026-11" / "2026"） */
export const dateTo = (unit: 'month' | 'year') => (v: unknown) => {
  const s = String(v ?? '');
  if (!/^\d{4}-\d{2}/.test(s)) return '*';
  return unit === 'month' ? s.slice(0, 7) : s.slice(0, 4);
};

/** 少数のカテゴリを「その他」にまとめる */
export const topCategories = (keep: string[], other = 'その他') => (v: unknown) => (keep.includes(String(v)) ? String(v) : other);

/** 値を隠す（最も強い一般化） */
export const suppress = () => () => '*';

export interface Hierarchy {
  column: string;
  /** 弱い順の一般化。0 番目は「そのまま」を表すので含めない */
  levels: ((v: unknown) => string)[];
}

/** 列ごとの段階を指定して一般化する */
export function generalize(rows: Row[], hierarchies: Hierarchy[], levels: number[]): Row[] {
  return rows.map((r) => {
    const out: Row = { ...r };
    hierarchies.forEach((h, i) => {
      const lv = levels[i] ?? 0;
      if (lv > 0) out[h.column] = h.levels[Math.min(lv, h.levels.length) - 1]!(r[h.column]);
    });
    return out;
  });
}

/**
 * 目標の k を満たす最も弱い一般化を探す（段階の合計が小さい順。同じなら情報の損失＝抑制する行が少ない順）。
 * maxSuppression（行の割合）までは、k 未満のまとまりの行を削除して満たしてよい
 */
export function anonymize(rows: Row[], hierarchies: Hierarchy[], { k = 5, maxSuppression = 0.02, l, sensitive }: { k?: number; maxSuppression?: number; l?: number; sensitive?: string } = {}) {
  const qi = hierarchies.map((h) => h.column);
  const combos: number[][] = [[]];
  for (const h of hierarchies) {
    const next: number[][] = [];
    for (const c of combos) for (let lv = 0; lv <= h.levels.length; lv++) next.push([...c, lv]);
    combos.splice(0, combos.length, ...next);
  }
  let best: { levels: number[]; rows: Row[]; suppressed: number; assessment: Assessment } | null = null;
  for (const levels of combos.sort((a, b) => a.reduce((x, y) => x + y, 0) - b.reduce((x, y) => x + y, 0))) {
    const sum = levels.reduce((x, y) => x + y, 0);
    if (best && sum > best.levels.reduce((x, y) => x + y, 0)) break; // より強い一般化は見ない
    const g = generalize(rows, hierarchies, levels);
    const a = assess(g, qi, { k, l, sensitive });
    if (a.atRiskRows > rows.length * maxSuppression) continue;
    const risky = new Set(a.atRisk.map((c) => c.key));
    const kept = g.filter((r) => !risky.has(keyOf(r, qi)));
    if (!best || a.atRiskRows < best.suppressed) best = { levels, rows: kept, suppressed: a.atRiskRows, assessment: assess(kept, qi, { k, l, sensitive }) };
  }
  if (!best) return null;
  return { levels: Object.fromEntries(hierarchies.map((h, i) => [h.column, best!.levels[i]!])), rows: best.rows, suppressedRows: best.suppressed, assessment: best.assessment };
}
