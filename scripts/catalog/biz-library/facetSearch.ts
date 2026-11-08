import { escapeLike } from './listQuery';

/**
 * 絞り込み検索（中古車・不動産・求人など）の部品: URL のクエリを項目定義で検証して条件にし、安全な WHERE 句を組み立て、
 * 「他の条件を保ったまま、各項目の候補ごとの件数」（ファセット件数）を出す。SQL に入る識別子（列名）は項目定義にあるものだけで、値は常にプレースホルダー。
 * 例: ?maker=toyota&maker=honda&price_max=1500000&hybrid=1&q=プリウス
 */
export type FieldSpec =
  | { type: 'enum'; column: string; max?: number }                       // 複数選択（?maker=a&maker=b → IN）
  | { type: 'range'; column: string; min?: number; max?: number; integer?: boolean } // ?price_min= / ?price_max=
  | { type: 'boolean'; column: string }                                   // ?hybrid=1
  | { type: 'text'; columns: readonly string[]; normalize?: (s: string) => string }; // ?q=（部分一致）。normalize で検索語を列の保存形式にそろえる（空白で区切った語ごとに適用する。例: ひらがな→カタカナ）。FTS を使う場合は別途
export type Spec = Record<string, FieldSpec>;
export type Filters = Record<string, string[] | { min?: number; max?: number } | boolean | string>;
export type ParseResult = { filters: Filters; errors: string[] };

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const all = (q: URLSearchParams | Record<string, string | string[] | undefined>, key: string): string[] => {
  if (q instanceof URLSearchParams) return q.getAll(key);
  const v = q[key];
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
};
const num = (s: string) => (s.trim() !== '' && /^-?\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : NaN);

/** 検索条件の検証。定義にない項目は無視（SQL に渡らない）、値の誤りは errors に集める。 */
export function parseSearch(q: URLSearchParams | Record<string, string | string[] | undefined>, spec: Spec): ParseResult {
  const filters: Filters = {};
  const errors: string[] = [];
  for (const [name, f] of Object.entries(spec)) {
    if (f.type === 'enum') {
      const vals = [...new Set(all(q, name).flatMap((v) => v.split(',')).map((v) => v.trim()).filter(Boolean))];
      if (vals.length > (f.max ?? 20)) errors.push(`${name}: 選択は ${f.max ?? 20} 個までです`);
      else if (vals.some((v) => v.length > 100)) errors.push(`${name}: 値が長すぎます`);
      else if (vals.length) filters[name] = vals;
    } else if (f.type === 'range') {
      const r: { min?: number; max?: number } = {};
      for (const side of ['min', 'max'] as const) {
        const raw = all(q, `${name}_${side}`)[0];
        if (raw === undefined || raw === '') continue;
        const n = num(raw);
        if (!Number.isFinite(n) || (f.integer && !Number.isInteger(n)) || n < (f.min ?? -Infinity) || n > (f.max ?? Infinity)) errors.push(`${name}_${side}: 数値が正しくありません`);
        else r[side] = n;
      }
      if (r.min !== undefined && r.max !== undefined && r.min > r.max) errors.push(`${name}: 下限が上限を超えています`);
      else if (r.min !== undefined || r.max !== undefined) filters[name] = r;
    } else if (f.type === 'boolean') {
      const raw = all(q, name)[0];
      if (raw === undefined || raw === '') continue;
      if (raw === '1' || raw === 'true') filters[name] = true;
      else if (raw !== '0' && raw !== 'false') errors.push(`${name}: 1 または 0 で指定してください`);
      // 0 / false は「条件なし」（未指定と同じ）。「ハイブリッドでない車」を探す用途は enum で別に定義する
    } else {
      const raw = all(q, name)[0]?.trim();
      if (raw && raw.length > 100) errors.push(`${name}: 検索語が長すぎます`);
      else if (raw) {
        // 語ごとに正規化する（かな正規化の関数は空白を取り除くことが多く、全体に掛けると「ホンダ white」が 1 語になってしまう）
        const words = raw.split(/\s+/).filter(Boolean).slice(0, 5).map((w) => (f.normalize ? f.normalize(w) : w.normalize('NFKC'))).filter(Boolean);
        if (words.length) filters[name] = words.join(' ');
      }
    }
  }
  return { filters, errors };
}

export type Where = { sql: string; args: (string | number)[] };
/** 条件を WHERE 句（"WHERE" は付けない。条件が無ければ "1 = 1"）にする。exclude に項目名を渡すと、その項目の条件だけを除く（ファセット件数用）。 */
export function buildWhere(filters: Filters, spec: Spec, o: { exclude?: string; base?: Where } = {}): Where {
  const parts: string[] = o.base ? [`(${o.base.sql})`] : [];
  const args: (string | number)[] = o.base ? [...o.base.args] : [];
  for (const [name, value] of Object.entries(filters)) {
    const f = spec[name];
    if (!f || name === o.exclude) continue; // 定義にない項目は条件にしない
    if (f.type === 'enum') {
      const vals = value as string[];
      parts.push(`${col(f.column)} IN (${vals.map(() => '?').join(', ')})`);
      args.push(...vals);
    } else if (f.type === 'range') {
      const r = value as { min?: number; max?: number };
      if (r.min !== undefined) (parts.push(`${col(f.column)} >= ?`), args.push(r.min));
      if (r.max !== undefined) (parts.push(`${col(f.column)} <= ?`), args.push(r.max));
    } else if (f.type === 'boolean') {
      parts.push(`${col(f.column)} = 1`);
    } else {
      // 空白区切りの語をすべて含む（AND）。LIKE のワイルドカードは無効化
      const words = String(value).split(/\s+/).filter(Boolean).slice(0, 5);
      for (const w of words) {
        parts.push(`(${f.columns.map((c) => `${col(c)} LIKE ? ESCAPE '\\'`).join(' OR ')})`);
        args.push(...f.columns.map(() => `%${escapeLike(w)}%`));
      }
    }
  }
  return { sql: parts.length ? parts.join(' AND ') : '1 = 1', args };
}
function col(name: string): string {
  if (!IDENT.test(name)) throw new RangeError(`invalid column name: ${name}`);
  return name;
}

export type Executor = (sql: string, ...args: (string | number)[]) => Record<string, unknown>[];
export type FacetValue = { value: string; count: number };
/**
 * 各項目（enum）の候補ごとの件数。ある項目の件数は「その項目自身の条件を除いた」絞り込み結果で数える
 * （「トヨタ」を選んでいても、ホンダの件数が 0 にならず、選び直せる）。range 項目は現在の絞り込みでの最小・最大を返す。
 */
export function facetCounts(run: Executor, table: string, filters: Filters, spec: Spec, fields: readonly string[], o: { base?: Where; limit?: number } = {}): Record<string, FacetValue[] | { min: number | null; max: number | null }> {
  const out: Record<string, FacetValue[] | { min: number | null; max: number | null }> = {};
  for (const name of fields) {
    const f = spec[name];
    if (!f || (f.type !== 'enum' && f.type !== 'range')) throw new RangeError(`not a facet field: ${name}`);
    const w = buildWhere(filters, spec, { exclude: name, base: o.base });
    if (f.type === 'enum') {
      const rows = run(`SELECT ${col(f.column)} AS value, COUNT(*) AS count FROM ${col(table)} WHERE ${w.sql} AND ${col(f.column)} IS NOT NULL GROUP BY ${col(f.column)} ORDER BY count DESC, value LIMIT ${Math.min(o.limit ?? 50, 200)}`, ...w.args);
      out[name] = rows.map((r) => ({ value: String(r.value), count: Number(r.count) }));
    } else {
      const r = run(`SELECT MIN(${col(f.column)}) AS min, MAX(${col(f.column)}) AS max FROM ${col(table)} WHERE ${w.sql}`, ...w.args)[0] ?? {};
      out[name] = { min: (r.min as number | null) ?? null, max: (r.max as number | null) ?? null };
    }
  }
  return out;
}
