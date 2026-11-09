/**
 * 複数人の空き時間から、会議・面接の候補枠を探す（面接官 2〜3 人 + 候補者 + 会議室）。
 * - 開始時刻は刻みの倍数（30 分刻みなら :00 と :30）にそろえる
 * - 各人の「空いている時間帯」（営業時間 − 既存の予定）の共通部分を求め、所要時間 + 前後の余裕（バッファ）が入る開始時刻を、刻み（既定 30 分）ごとに挙げる
 * - required は全員が空いている枠だけ。optional（オプションの参加者）は空いている人数の多い枠を優先する
 * - 候補は optional が多く参加できる順、同じなら開始が早い順。結果は入力の順に左右されない
 * 区間は [開始, 終了)（終了ちょうどに次の予定を入れられる）。時刻は ISO 8601（タイムゾーン付き）。営業時間などの「空き」は呼び出し側で区間として作って渡す。
 */
export type Span = { start: string; end: string };
export type Person = { id: string; /** 空いている時間帯（予定を引いた後） */ free: readonly Span[]; optional?: boolean };
export type Slot = { start: string; end: string; attendees: string[]; missingOptional: string[] };

const t = (s: string): number => {
  const ms = /(?:Z|[+-]\d{2}:?\d{2})$/.test(s) ? Date.parse(s) : NaN;
  if (Number.isNaN(ms)) throw new RangeError(`invalid time (ISO 8601 with time zone): ${s}`);
  return ms;
};
const iso = (ms: number) => new Date(ms).toISOString();
const MIN = 60_000;

/** 区間を開始順に並べ、重なる・接する区間を 1 つにまとめる。終了が開始以前の区間は例外。 */
export function normalizeSpans(spans: readonly Span[]): [number, number][] {
  const xs = spans.map((s) => { const a = t(s.start); const b = t(s.end); if (b <= a) throw new RangeError(`span must end after it starts: ${s.start}`); return [a, b] as [number, number]; }).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const out: [number, number][] = [];
  for (const x of xs) { const last = out[out.length - 1]; if (last && x[0] <= last[1]) last[1] = Math.max(last[1], x[1]); else out.push([...x]); }
  return out;
}
/** 営業時間などの区間 base から、予定 busy を引いた空き。 */
export function subtractSpans(base: readonly Span[], busy: readonly Span[]): Span[] {
  const b = normalizeSpans(busy);
  const out: Span[] = [];
  for (const [s, e] of normalizeSpans(base)) {
    let cur = s;
    for (const [bs, be] of b) {
      if (be <= cur) continue;
      if (bs >= e) break;
      if (bs > cur) out.push({ start: iso(cur), end: iso(bs) });
      cur = Math.max(cur, be);
      if (cur >= e) break;
    }
    if (cur < e) out.push({ start: iso(cur), end: iso(e) });
  }
  return out;
}

export function findSlots(people: readonly Person[], o: { durationMin: number; bufferMin?: number; stepMin?: number; from?: string; to?: string; limit?: number; minOptional?: number }): Slot[] {
  const dur = o.durationMin; const buf = o.bufferMin ?? 0; const step = o.stepMin ?? 30; const limit = o.limit ?? 10;
  for (const [n, name, min] of [[dur, 'durationMin', 1], [buf, 'bufferMin', 0], [step, 'stepMin', 1], [limit, 'limit', 1]] as const) if (!Number.isInteger(n) || n < min) throw new RangeError(`${name} must be an integer >= ${min}`);
  const ids = new Set<string>();
  for (const p of people) { if (ids.has(p.id)) throw new RangeError(`duplicate person id: ${p.id}`); ids.add(p.id); }
  const required = people.filter((p) => !p.optional);
  if (required.length === 0) throw new RangeError('at least one required person is needed');
  const free = new Map(people.map((p) => [p.id, normalizeSpans(p.free)]));
  const lo = o.from ? t(o.from) : -Infinity; const hi = o.to ? t(o.to) : Infinity;
  // 候補の開始時刻: 必須の誰かの空きの開始から刻み幅ごと
  const starts = new Set<number>();
  const base = required.flatMap((p) => free.get(p.id)!.map(([s]) => s));
  if (base.length === 0) return [];
  const origin = Math.min(...base);
  const end = Math.max(...required.flatMap((p) => free.get(p.id)!.map(([, e]) => e)));
  // 開始時刻はキリのよい時刻（刻みの倍数。30 分刻みなら :00 と :30）にそろえる。空きが 10:15 から始まっても 10:15 開始にはしない
  for (let s = Math.ceil(origin / (step * MIN)) * step * MIN; s + dur * MIN <= end; s += step * MIN) starts.add(s);
  const fits = (id: string, s: number) => free.get(id)!.some(([a, b]) => a <= s - buf * MIN && s + (dur + buf) * MIN <= b);
  const out: (Slot & { n: number; ms: number })[] = [];
  for (const s of [...starts].sort((a, b) => a - b)) {
    if (s < lo || s + dur * MIN > hi) continue;
    if (!required.every((p) => fits(p.id, s))) continue;
    const opt = people.filter((p) => p.optional);
    const here = opt.filter((p) => fits(p.id, s)).map((p) => p.id).sort();
    if (here.length < (o.minOptional ?? 0)) continue;
    out.push({ start: iso(s), end: iso(s + dur * MIN), attendees: [...required.map((p) => p.id), ...here].sort(), missingOptional: opt.filter((p) => !here.includes(p.id)).map((p) => p.id).sort(), n: here.length, ms: s });
  }
  out.sort((a, b) => b.n - a.n || a.ms - b.ms);
  // 同じ人数なら早い順、人数が多い枠を先に。limit 件
  return out.slice(0, limit).map(({ n: _n, ms: _ms, ...slot }) => slot);
}
