/**
 * マッチングサービス（婚活・採用・メンター・取引先探し）の相性スコアと候補の並べ替え。機械学習ではなく、条件から説明できるスコア。
 * - scoreOneWay: 自分の希望（Pref の一覧）に対して相手の属性がどれだけ合うか（0〜1）。必須の条件を 1 つでも満たさなければ hardFail（候補から外す）。
 *     条件の種類: eq（一致）・in（候補のいずれか）・overlap（複数選択。希望した項目のうち相手が持っている割合）・range（範囲。範囲外は tolerance まで直線で下がる）・near（目標値に近いほど高い）
 *     重み付き平均（必須の条件は点数に入れない）。どの条件に合って、どれに合わなかったかも返す
 * - mutualScore: 双方向の相性。お互いの片方向のスコアの調和平均（片方が低いと全体が低くなる）。どちらかが hardFail なら 0 で外す
 * - activityFactor: 最近活動している人を少し上げる（最後の活動からの経過で半減。点数に 0.7〜1.0 の係数）
 * - rank: 候補を相性の高い順に並べる。除外する ID（ブロック・既に評価した相手）、同じ値（地域など）が上位に偏らないための多様性の上限、上位 N 件
 */
export type Value = string | number | boolean | readonly string[];
export type Attrs = Record<string, Value | undefined>;
export type Pref =
  | { field: string; op: 'eq'; value: string | number | boolean; weight?: number; required?: boolean }
  | { field: string; op: 'in'; value: readonly (string | number)[]; weight?: number; required?: boolean }
  | { field: string; op: 'overlap'; value: readonly string[]; weight?: number; required?: boolean }
  | { field: string; op: 'range'; min?: number; max?: number; tolerance?: number; weight?: number; required?: boolean }
  | { field: string; op: 'near'; value: number; tolerance: number; weight?: number; required?: boolean };
export type OneWay = { score: number; hardFail: boolean; matched: string[]; missed: string[] };

const norm = (v: unknown) => (typeof v === 'string' ? v.normalize('NFKC').trim().toLowerCase() : v);
function itemScore(p: Pref, v: Value | undefined): number {
  if (v === undefined) return 0;
  switch (p.op) {
    case 'eq': return norm(v) === norm(p.value) ? 1 : 0;
    case 'in': return (p.value as readonly unknown[]).map(norm).includes(norm(v as string | number)) ? 1 : 0;
    case 'overlap': { const have = new Set((Array.isArray(v) ? v : [v]).map((x) => norm(x as string))); const want = p.value.map((x) => norm(x)); return want.length === 0 ? 1 : want.filter((w) => have.has(w)).length / want.length; }
    case 'range': {
      if (typeof v !== 'number') return 0;
      const below = p.min !== undefined && v < p.min ? p.min - v : 0, above = p.max !== undefined && v > p.max ? v - p.max : 0, out = below + above;
      const tol = p.tolerance ?? 0; return out === 0 ? 1 : tol > 0 ? Math.max(0, 1 - out / tol) : 0;
    }
    case 'near': return typeof v === 'number' ? Math.max(0, 1 - Math.abs(v - p.value) / p.tolerance) : 0;
  }
}
function checkPref(p: Pref) {
  if (p.weight !== undefined && !(p.weight >= 0 && Number.isFinite(p.weight))) throw new RangeError(`weight must be non-negative: ${p.field}`);
  if (p.op === 'near' && !(p.tolerance > 0)) throw new RangeError('near requires a positive tolerance');
  if (p.op === 'range' && p.min !== undefined && p.max !== undefined && p.min > p.max) throw new RangeError(`range min exceeds max: ${p.field}`);
  if (p.op === 'range' && p.tolerance !== undefined && !(p.tolerance >= 0)) throw new RangeError('tolerance must be non-negative');
}
export function scoreOneWay(prefs: readonly Pref[], attrs: Attrs): OneWay {
  const matched: string[] = [], missed: string[] = []; let hard = false, num = 0, den = 0;
  for (const p of prefs) {
    checkPref(p);
    const s = itemScore(p, attrs[p.field]);
    if (p.required) { if (s < 1) { hard = true; missed.push(p.field); } else matched.push(p.field); continue; }
    const w = p.weight ?? 1; num += w * s; den += w;
    (s >= 0.999 ? matched : missed).push(p.field);
  }
  return { score: den === 0 ? 1 : Math.round((num / den) * 10000) / 10000, hardFail: hard, matched, missed };
}
export function mutualScore(a: OneWay, b: OneWay): number {
  if (a.hardFail || b.hardFail) return 0;
  const s = a.score + b.score; return s === 0 ? 0 : Math.round(((2 * a.score * b.score) / s) * 10000) / 10000;
}
export function activityFactor(lastActiveAt: number | undefined, now: number, halfLifeDays = 14): number {
  if (lastActiveAt === undefined || !Number.isFinite(lastActiveAt)) return 0.7;
  if (!(halfLifeDays > 0)) throw new RangeError('halfLifeDays must be positive');
  const age = Math.max(0, now - lastActiveAt) / 86_400_000;
  return Math.round((0.7 + 0.3 * 0.5 ** (age / halfLifeDays)) * 10000) / 10000;
}

export type Candidate = { id: string; attrs: Attrs; prefs?: readonly Pref[]; lastActiveAt?: number };
export type Ranked = { id: string; score: number; mine: OneWay; theirs: OneWay; activity: number; demoted?: boolean };
export function rank(subject: { prefs: readonly Pref[]; attrs: Attrs }, candidates: readonly Candidate[], o: { now?: number; exclude?: ReadonlySet<string>; limit?: number; diversity?: { field: string; maxPerValue: number }; halfLifeDays?: number } = {}): Ranked[] {
  const now = o.now ?? Date.now(); const ids = new Set<string>();
  const scored: Ranked[] = [];
  for (const c of candidates) {
    if (ids.has(c.id)) throw new RangeError(`duplicate candidate id: ${c.id}`); ids.add(c.id);
    if (o.exclude?.has(c.id)) continue;
    const mine = scoreOneWay(subject.prefs, c.attrs), theirs = scoreOneWay(c.prefs ?? [], subject.attrs);
    const m = mutualScore(mine, theirs); if (m === 0 && (mine.hardFail || theirs.hardFail)) continue;
    const activity = activityFactor(c.lastActiveAt, now, o.halfLifeDays);
    scored.push({ id: c.id, score: Math.round(m * activity * 10000) / 10000, mine, theirs, activity });
  }
  scored.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  let out = scored;
  if (o.diversity) {
    const { field, maxPerValue } = o.diversity; if (!(maxPerValue >= 1)) throw new RangeError('maxPerValue must be >= 1');
    const seen = new Map<string, number>(); const keep: Ranked[] = [], later: Ranked[] = [];
    const attrOf = new Map(candidates.map((c) => [c.id, c.attrs[field]]));
    for (const r of scored) { const k = String(norm(attrOf.get(r.id) as string) ?? ''); const n = seen.get(k) ?? 0; if (n < maxPerValue) { keep.push(r); seen.set(k, n + 1); } else later.push({ ...r, demoted: true }); }
    out = [...keep, ...later];
  }
  return o.limit === undefined ? out : out.slice(0, o.limit);
}
