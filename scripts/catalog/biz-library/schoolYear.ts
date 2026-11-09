/**
 * 年度・満年齢・クラス年齢・学年（保育園・幼稚園・学校・習い事）。日付は 'YYYY-MM-DD'。
 * 法律上の年齢（年齢計算ニ関スル法律）は「誕生日の前日の終わり」に 1 つ増えるため、4/1 生まれは 3/31 に年をとり、前の学年（早生まれ）に入る。
 * 普段の満年齢（誕生日当日に増える）とは 4/1 生まれ・2/29 生まれで結果が違うので、用途に合わせて使い分ける。
 */
export type DateStr = string;
function parts(s: DateStr): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const y = Number(m?.[1]), mo = Number(m?.[2]), d = Number(m?.[3]);
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (!m || t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) throw new RangeError(`invalid date: ${s}`);
  return [y, mo, d];
}
const nextDay = (s: DateStr): DateStr => {
  const [y, m, d] = parts(s);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
};

/** 年度（既定は 4 月始まり）。2027-03-31 → 2026、2027-04-01 → 2027。 */
export function fiscalYearOf(date: DateStr, startMonth = 4): number {
  if (!Number.isInteger(startMonth) || startMonth < 1 || startMonth > 12) throw new RangeError('startMonth must be 1-12');
  const [y, m] = parts(date);
  return m >= startMonth ? y : y - 1;
}
/** 年度の初日と末日。 */
export function fiscalYearRange(fy: number, startMonth = 4): { from: DateStr; to: DateStr } {
  if (!Number.isInteger(fy) || fy < 1900 || fy > 2999) throw new RangeError('invalid fiscal year');
  const from = `${fy}-${String(startMonth).padStart(2, '0')}-01`;
  const end = new Date(Date.UTC(fy + 1, startMonth - 1, 0)).toISOString().slice(0, 10);
  return { from, to: end };
}

/** 普段の満年齢: 誕生日の当日に 1 つ増える。2/29 生まれは平年は 3/1 に増える。on が誕生日より前なら例外。 */
export function ageOn(birth: DateStr, on: DateStr): number {
  const [by, bm, bd] = parts(birth), [y, m, d] = parts(on);
  if (on < birth) throw new RangeError('on is before birth');
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
/**
 * 法律上の満年齢: 誕生日の前日に 1 つ増える（4/1 生まれは 3/31、2/29・3/1 生まれは平年 2/28）。学年・クラス年齢・年齢要件の判定に使う。
 * 「誕生日の前日」から数えると閏年の 3/1 生まれ（前日が 2/29）を誤るため、「翌日の普段の満年齢」で求める。
 */
export function legalAgeOn(birth: DateStr, on: DateStr): number {
  if (on < birth) throw new RangeError('on is before birth');
  return ageOn(birth, nextDay(on));
}

/**
 * その年度のクラス年齢（年度初日時点の年齢 = 前日 3/31 の終わりまでに達した法律上の年齢 = 4/1 の普段の満年齢）。
 * 保育園の「0 歳児クラス〜5 歳児クラス」。4/2〜翌 4/1 生まれが同じクラスで、4/1 生まれは上のクラス（早生まれ）。
 * 例: 2026 年度の 5 歳児クラス（年長）は 2020-04-02〜2021-04-01 生まれ。
 */
export function classAge(birth: DateStr, fy: number, startMonth = 4): number {
  const { from } = fiscalYearRange(fy, startMonth);
  if (from < birth) return -1; // 年度初日にはまだ生まれていない（年度の途中で生まれた子は 0 歳児クラス扱いにするかは園の運用）
  return ageOn(birth, from);
}
/** 保育園・幼稚園の区分。0〜5 歳児クラス、それ以外は null（未就園の年齢・就学）。 */
export function nurseryClassLabel(age: number): string | null {
  return Number.isInteger(age) && age >= 0 && age <= 5 ? `${age}歳児` : null;
}
/**
 * 学校の学年（満 6 歳に達した日の翌日以後の最初の 4/1 に小学 1 年。2026 年度の小学 1 年は 2019-04-02〜2020-04-01 生まれ）。小 1〜6・中 1〜3・高 1〜3 を返し、範囲外は null。
 * 留年・飛び級・就学猶予は考慮しない（在籍の記録を正とする）。
 */
export function schoolGrade(birth: DateStr, fy: number): { stage: '小学' | '中学' | '高校'; grade: number; label: string } | null {
  const n = classAge(birth, fy) - 5; // 6 歳 → 1 年
  if (n >= 1 && n <= 6) return { stage: '小学', grade: n, label: `小学${n}年` };
  if (n >= 7 && n <= 9) return { stage: '中学', grade: n - 6, label: `中学${n - 6}年` };
  if (n >= 10 && n <= 12) return { stage: '高校', grade: n - 9, label: `高校${n - 9}年` };
  return null;
}
