/**
 * データのプロファイリング: 初めて受け取った CSV・JSON・DB の抽出結果を、列ごとに調べて要約する。
 *
 * 列ごとに: 推定した型（integer / number / boolean / date / datetime / email / url / string / empty）と型ごとの件数、
 * 欠損（null・空文字・"NULL" "N/A" "-" など）の件数と割合、異なる値の数（distinctLimit まで正確、それ以上は「以上」）、
 * 最頻値の上位、最小・最大・平均・標準偏差（数値）、最短・最長の文字数、値の形（"999-9999" "AAA-999" のようなパターン）の上位、
 * 前後の空白・全角数字・制御文字などの「注意すべき値」の件数を返す。
 * - 先頭 0 の数字（郵便番号・社員番号）や 16 桁を超える数字は、数値にすると壊れるので string として扱う
 * - 行はイテレータで受け取り、メモリは列数 × distinctLimit 程度に抑える（巨大 CSV でもストリームで回せる）
 */

export type ValueType = 'empty' | 'integer' | 'number' | 'boolean' | 'date' | 'datetime' | 'email' | 'url' | 'string';

const NULLS = new Set(['', 'null', 'NULL', 'Null', 'N/A', 'n/a', 'NA', '#N/A', '-', 'なし', 'nil', 'None', 'undefined']);

export function classify(v: unknown): ValueType {
  if (v === null || v === undefined) return 'empty';
  if (typeof v === 'boolean') return 'boolean';
  if (typeof v === 'number') return Number.isFinite(v) ? (Number.isInteger(v) ? 'integer' : 'number') : 'string';
  if (v instanceof Date) return 'datetime';
  const s = String(v).trim();
  if (NULLS.has(s)) return 'empty';
  if (/^-?(0|[1-9]\d{0,15})$/.test(s)) return 'integer';
  if (/^-?(0|[1-9]\d*)\.\d+$/.test(s) && s.replace(/[-.]/g, '').length <= 16) return 'number';
  if (/^(true|false|TRUE|FALSE|True|False)$/.test(s)) return 'boolean';
  if (/^\d{4}[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])$/.test(s)) return 'date';
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.test(s)) return 'datetime';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return 'email';
  if (/^https?:\/\/[^\s]+$/i.test(s)) return 'url';
  return 'string';
}

/** 値の形: 数字 → 9、英大文字 → A、英小文字 → a、かな・漢字 → あ、それ以外はそのまま。連続は 6 文字以上で省略 */
export function patternOf(v: string): string {
  let out = '';
  for (const ch of v) {
    const c = /[0-9]/.test(ch) ? '9' : /[A-Z]/.test(ch) ? 'A' : /[a-z]/.test(ch) ? 'a' : /[぀-ヿ㐀-鿿ｦ-ﾟ]/.test(ch) ? 'あ' : ch;
    out += c;
  }
  return out.replace(/(9|A|a|あ)\1{5,}/g, (m, c: string) => `${c}{${m.length}}`).slice(0, 40);
}

export interface ColumnProfile {
  name: string;
  count: number;
  missing: number;
  missingRate: number;
  inferredType: ValueType;
  types: Partial<Record<ValueType, number>>;
  distinct: number;
  distinctIsLowerBound: boolean;
  top: { value: string; count: number }[];
  patterns: { pattern: string; count: number }[];
  numeric?: { min: number; max: number; mean: number; stddev: number };
  length: { min: number; max: number };
  issues: { leadingTrailingSpace: number; fullWidthDigits: number; controlChars: number; leadingZero: number };
}

interface Acc {
  count: number;
  missing: number;
  types: Map<ValueType, number>;
  values: Map<string, number>;
  overflow: boolean;
  patterns: Map<string, number>;
  n: number;
  mean: number;
  m2: number;
  min: number;
  max: number;
  lenMin: number;
  lenMax: number;
  issues: ColumnProfile['issues'];
}

const newAcc = (): Acc => ({ count: 0, missing: 0, types: new Map(), values: new Map(), overflow: false, patterns: new Map(), n: 0, mean: 0, m2: 0, min: Infinity, max: -Infinity, lenMin: Infinity, lenMax: 0, issues: { leadingTrailingSpace: 0, fullWidthDigits: 0, controlChars: 0, leadingZero: 0 } });

/** 型の多数決。ただし integer と number が混ざれば number、日付と日時なら datetime。空以外の 95% 以上を占める型が無ければ string */
function inferType(types: Map<ValueType, number>): ValueType {
  const nonEmpty = [...types].filter(([t]) => t !== 'empty');
  const total = nonEmpty.reduce((a, [, n]) => a + n, 0);
  if (total === 0) return 'empty';
  const get = (t: ValueType) => types.get(t) ?? 0;
  if (get('integer') + get('number') >= total * 0.95) return get('number') ? 'number' : 'integer';
  if (get('date') + get('datetime') >= total * 0.95) return get('datetime') ? 'datetime' : 'date';
  const [best, n] = nonEmpty.sort((a, b) => b[1] - a[1])[0]!;
  return n >= total * 0.95 ? best : 'string';
}

export function profile(rows: Iterable<Record<string, unknown>>, { distinctLimit = 10_000, topN = 5, maxPatterns = 200 }: { distinctLimit?: number; topN?: number; maxPatterns?: number } = {}): { rows: number; columns: ColumnProfile[] } {
  const accs = new Map<string, Acc>();
  let rowCount = 0;
  for (const row of rows) {
    rowCount++;
    for (const key of Object.keys(row)) if (!accs.has(key)) {
      const a = newAcc();
      a.count = rowCount - 1; // 途中から現れた列: それまでの行は欠損
      a.missing = rowCount - 1;
      if (rowCount > 1) a.types.set('empty', rowCount - 1);
      accs.set(key, a);
    }
    for (const [key, a] of accs) {
      const v = row[key];
      a.count++;
      const t = classify(v);
      a.types.set(t, (a.types.get(t) ?? 0) + 1);
      if (t === 'empty') {
        a.missing++;
        continue;
      }
      const s = v instanceof Date ? v.toISOString() : String(v);
      if (a.values.has(s)) a.values.set(s, a.values.get(s)! + 1);
      else if (a.values.size < distinctLimit) a.values.set(s, 1);
      else a.overflow = true;
      const p = patternOf(s.trim());
      if (a.patterns.has(p) || a.patterns.size < maxPatterns) a.patterns.set(p, (a.patterns.get(p) ?? 0) + 1);
      const len = [...s].length;
      a.lenMin = Math.min(a.lenMin, len);
      a.lenMax = Math.max(a.lenMax, len);
      if (s !== s.trim()) a.issues.leadingTrailingSpace++;
      if (/[０-９]/.test(s)) a.issues.fullWidthDigits++;
      // eslint-disable-next-line no-control-regex
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s)) a.issues.controlChars++;
      if (/^0\d+$/.test(s.trim())) a.issues.leadingZero++;
      if (t === 'integer' || t === 'number') {
        const x = Number(s);
        a.n++;
        const d = x - a.mean;
        a.mean += d / a.n; // Welford 法（桁落ちしにくい）
        a.m2 += d * (x - a.mean);
        a.min = Math.min(a.min, x);
        a.max = Math.max(a.max, x);
      }
    }
  }
  const columns = [...accs].map(([name, a]): ColumnProfile => {
    let inferred = inferType(a.types);
    if (a.issues.leadingZero > 0 && inferred === 'string' && (a.types.get('integer') ?? 0) > 0) inferred = 'string';
    const top = [...a.values].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, topN).map(([value, count]) => ({ value, count }));
    const patterns = [...a.patterns].sort((x, y) => y[1] - x[1]).slice(0, topN).map(([pattern, count]) => ({ pattern, count }));
    return {
      name,
      count: a.count,
      missing: a.missing,
      missingRate: a.count ? a.missing / a.count : 0,
      inferredType: inferred,
      types: Object.fromEntries(a.types),
      distinct: a.values.size,
      distinctIsLowerBound: a.overflow,
      top,
      patterns,
      ...(a.n ? { numeric: { min: a.min, max: a.max, mean: a.mean, stddev: a.n > 1 ? Math.sqrt(a.m2 / (a.n - 1)) : 0 } } : {}),
      length: { min: a.lenMin === Infinity ? 0 : a.lenMin, max: a.lenMax },
      issues: a.issues,
    };
  });
  // 先頭 0 を含む数字の列は、数値にすると 0 が消えるので string にする
  for (const c of columns) if (c.issues.leadingZero > 0 && (c.inferredType === 'integer' || c.inferredType === 'number')) c.inferredType = 'string';
  return { rows: rowCount, columns };
}

/** 要約を人が読む 1 列 1 行の文字列にする（レポート・ログ用） */
export function formatProfile(p: ReturnType<typeof profile>): string {
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  return [`${p.rows} 行 × ${p.columns.length} 列`, ...p.columns.map((c) => {
    const warn = Object.entries(c.issues).filter(([, n]) => n > 0).map(([k, n]) => `${k}=${n}`);
    return `${c.name}: ${c.inferredType} 欠損 ${pct(c.missingRate)} 種類 ${c.distinct}${c.distinctIsLowerBound ? '+' : ''}${c.numeric ? ` 範囲 ${c.numeric.min}〜${c.numeric.max}` : ''}${c.top[0] ? ` 最頻 "${c.top[0].value}"(${c.top[0].count})` : ''}${warn.length ? ` 注意 ${warn.join(' ')}` : ''}`;
  })].join('\n');
}
