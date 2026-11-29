/**
 * 当番表・オンコールの自動作成（ローテーション）。人の順番で一定日数ずつ割り当て、休暇などで入れない人は飛ばして、
 * 回数の偏りを抑える。個別の交代（オーバーライド）と、ある日・時刻の担当を引く処理を含む。日付は 'YYYY-MM-DD'。外部ライブラリ不要。
 */
export type Shift = { person: string; from: string; to: string }; // to は最終日（含む）
export type Unavailable = Record<string, { from: string; to: string }[]>;
export class RotationError extends Error {}

const DAY = 86_400_000;
const parse = (s: string) => {
  const t = Date.parse(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== s) throw new RotationError(`日付は実在する YYYY-MM-DD にしてください: ${s}`);
  return t;
};
const fmt = (t: number) => new Date(t).toISOString().slice(0, 10);

function blocked(person: string, from: number, to: number, un: Unavailable) {
  return (un[person] ?? []).some((r) => parse(r.from) <= to && parse(r.to) >= from); // 期間が 1 日でも重なれば不可
}

/**
 * start〜end（含む）を shiftDays 日ずつに区切り、順番に担当を決める。
 * その区間に入れない人は飛ばして次の人へ。全員が入れない区間は person を null にして返す（人が足りない警告に使う）。
 * 同じ人が連続しないように（人数が 2 人以上なら）、直前の担当は避ける。
 * 偏りの抑制: 候補のうち、これまでの担当日数が最も少ない人を、順番の近い順に選ぶ。
 */
export function generateRotation(o: { people: string[]; start: string; end: string; shiftDays?: number; unavailable?: Unavailable; startIndex?: number }): { shifts: (Omit<Shift, 'person'> & { person: string | null })[]; load: Record<string, number> } {
  const { people } = o;
  if (!people.length || new Set(people).size !== people.length) throw new RotationError('担当者は 1 人以上で、重複しないようにしてください');
  const shiftDays = o.shiftDays ?? 7;
  if (!Number.isInteger(shiftDays) || shiftDays < 1) throw new RotationError('shiftDays は 1 以上の整数にしてください');
  const start = parse(o.start), end = parse(o.end);
  if (end < start) throw new RotationError('end は start 以降にしてください');
  const un = o.unavailable ?? {};
  const load: Record<string, number> = Object.fromEntries(people.map((p) => [p, 0]));
  const shifts: { person: string | null; from: string; to: string }[] = [];
  let cursor = (o.startIndex ?? 0) % people.length;
  let prev: string | null = null;
  for (let t = start; t <= end; t += shiftDays * DAY) {
    const last = Math.min(t + (shiftDays - 1) * DAY, end);
    const days = (last - t) / DAY + 1;
    // 順番に並べ直した候補（cursor から）から、入れる人を選ぶ
    const ordered = people.map((_, i) => people[(cursor + i) % people.length]!);
    const free = ordered.filter((p) => !blocked(p, t, last, un) && (people.length < 2 || p !== prev));
    const pool = free.length ? free : ordered.filter((p) => !blocked(p, t, last, un)); // 避けると誰もいないなら連続も許す
    const person = pool.length ? pool.reduce((best, p) => (load[p]! < load[best]! ? p : best), pool[0]!) : null;
    if (person) { load[person]! += days; cursor = (people.indexOf(person) + 1) % people.length; prev = person; }
    shifts.push({ person, from: fmt(t), to: fmt(last) });
  }
  return { shifts, load };
}

/** 個別の交代を重ねる（休暇の代わり・シフト交換）。overrides は日付範囲ごとの担当で、あとのものが優先 */
export function applyOverrides(shifts: Shift[], overrides: Shift[]): Shift[] {
  const days: Map<string, string> = new Map();
  for (const s of [...shifts, ...overrides]) for (let t = parse(s.from); t <= parse(s.to); t += DAY) days.set(fmt(t), s.person);
  const keys = [...days.keys()].sort();
  const out: Shift[] = [];
  for (const k of keys) {
    const p = days.get(k)!, last = out.at(-1);
    if (last && last.person === p && parse(k) - parse(last.to) === DAY) last.to = k;
    else out.push({ person: p, from: k, to: k });
  }
  return out;
}
/** ある日の担当（なければ undefined） */
export function whoIsOn(shifts: { person: string | null; from: string; to: string }[], date: string): string | null | undefined {
  parse(date);
  return shifts.find((s) => s.from <= date && date <= s.to)?.person;
}
