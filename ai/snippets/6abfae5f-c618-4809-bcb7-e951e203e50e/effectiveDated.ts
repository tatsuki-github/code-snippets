/**
 * 有効期間つきの値（税率・保険料率・手数料・単価表など「施行日から変わる」設定）。版を施行日（YYYY-MM-DD）で並べ、
 * 日付を渡すとその日に有効な版を返す。月の途中で変わる期間を、版ごとの区間に分けることもできる。日付は暦の日付（時刻・時差なし）の文字列で扱う。
 */
export type Version<T> = { /** この日から有効（その日を含む）。 */ validFrom: string; value: T; /** 根拠（法令名・通達・社内決裁の番号など）。 */ source?: string };
export type Timeline<T> = readonly Version<T>[];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** 実在する暦の日付か（2026-02-30 のような存在しない日は false）。 */
export function isDate(s: string): boolean {
  if (!DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const addDays = (date: string, days: number): string => {
  if (!isDate(date)) throw new RangeError('invalid date');
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** 2 つの日付の差（to - from の日数）。 */
export const daysBetween = (from: string, to: string): number => {
  if (!isDate(from) || !isDate(to)) throw new RangeError('invalid date');
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
};

/** 定義の検査: 日付の形、昇順、同じ施行日の重複。問題の一覧を返す（空なら正しい）。 */
export function validateTimeline<T>(tl: Timeline<T>): string[] {
  const problems: string[] = [];
  tl.forEach((v, i) => {
    if (!isDate(v.validFrom)) problems.push(`[${i}] validFrom が正しい日付ではありません: ${v.validFrom}`);
    else if (i > 0 && isDate(tl[i - 1]!.validFrom)) {
      if (v.validFrom === tl[i - 1]!.validFrom) problems.push(`[${i}] 施行日が重複しています: ${v.validFrom}`);
      else if (v.validFrom < tl[i - 1]!.validFrom) problems.push(`[${i}] 施行日が昇順になっていません: ${v.validFrom}`);
    }
  });
  return problems;
}

/** その日に有効な版。最初の施行日より前は null（「未定義」を 0 や現行値で埋めない）。 */
export function versionAt<T>(tl: Timeline<T>, date: string): Version<T> | null {
  if (!isDate(date)) throw new RangeError('invalid date');
  let found: Version<T> | null = null;
  for (const v of tl) { if (v.validFrom <= date) found = v; else break; } // tl は昇順
  return found;
}
/** versionAt の値だけ版。無ければ例外（税率の未設定を黙って 0 円として計算しない）。 */
export function valueAt<T>(tl: Timeline<T>, date: string): T {
  const v = versionAt(tl, date);
  if (!v) throw new RangeError(`${date} に有効な設定がありません`);
  return v.value;
}

/** 版を追加した新しい配列を返す（元は変えない）。同じ施行日は拒否。今日以前の施行日（遡及）は allowRetroactive: true のときだけ許可し、既に確定した計算のやり直しは呼び出し側で行う。 */
export function addVersion<T>(tl: Timeline<T>, v: Version<T>, o: { today: string; allowRetroactive?: boolean }): Version<T>[] {
  if (!isDate(v.validFrom) || !isDate(o.today)) throw new RangeError('invalid date');
  if (tl.some((x) => x.validFrom === v.validFrom)) throw new RangeError(`施行日 ${v.validFrom} の版は既にあります`);
  if (v.validFrom <= o.today && !o.allowRetroactive) throw new RangeError('過去の施行日の追加には allowRetroactive が必要です');
  return [...tl, v].sort((a, b) => (a.validFrom < b.validFrom ? -1 : 1));
}

export type Segment<T> = { from: string; to: string; days: number; version: Version<T> };
/**
 * 期間 [from, to]（両端を含む）を、有効な版が同じ区間に分ける。月の途中で料率が変わる月額料金・保険料の日割りなどに使う。
 * 期間の一部でも最初の施行日より前を含むと例外。
 */
export function splitByVersion<T>(tl: Timeline<T>, from: string, to: string): Segment<T>[] {
  if (!isDate(from) || !isDate(to) || to < from) throw new RangeError('invalid period');
  const first = versionAt(tl, from);
  if (!first) throw new RangeError(`${from} に有効な設定がありません`);
  const out: Segment<T>[] = [];
  let cur = from, ver = first;
  for (const v of tl) {
    if (v.validFrom <= from) continue;
    if (v.validFrom > to) break;
    out.push({ from: cur, to: addDays(v.validFrom, -1), days: daysBetween(cur, v.validFrom), version: ver });
    cur = v.validFrom; ver = v;
  }
  out.push({ from: cur, to, days: daysBetween(cur, to) + 1, version: ver });
  return out;
}
/** (from, to] の間に施行される版（改正の予定表・お知らせ用）。 */
export const changesBetween = <T>(tl: Timeline<T>, from: string, to: string): Version<T>[] => tl.filter((v) => v.validFrom > from && v.validFrom <= to);
