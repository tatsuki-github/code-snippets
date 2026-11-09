/**
 * 損害保険（自動車保険など）の保険料まわり: 解約返戻金（短期料率）・ノンフリート等級の更新・係数の掛け合わせ。
 * - shortRate / refundOnCancel: 1 年契約を途中で解約するときの返戻。既に経過した期間に応じた短期料率（7 日まで 10%・15 日まで 15%・1 か月 25% … 12 か月 100%）の分を保険会社が受け取り、残りを返す。経過の月数は端数を切り上げ
 * - nextGrade: ノンフリート等級（1〜20）。無事故は +1、3 等級ダウン事故は 1 件につき −3、1 等級ダウン事故は −1、ノーカウント事故のみなら据え置き。範囲は 1〜20
 * - premium: 基準保険料に各係数（等級割引・年齢条件・免許の色など）を順に掛け、最後に 1 回だけ端数処理（途中で丸めない）
 * 短期料率の表・等級ごとの割引率は保険会社の約款・料率で決まる。ここの既定の表は一般的な例で、利用先の約款で必ず確認する。日付は 'YYYY-MM-DD'。
 */
export type ShortRateTable = readonly { upToDays?: number; upToMonths?: number; rate: number }[];
/** 一般的な短期料率の例（約款で確認）。upToDays は経過日数、upToMonths は経過月数（端数切り上げ）。 */
export const DEFAULT_SHORT_RATES: ShortRateTable = [
  { upToDays: 7, rate: 0.10 }, { upToDays: 15, rate: 0.15 },
  { upToMonths: 1, rate: 0.25 }, { upToMonths: 2, rate: 0.35 }, { upToMonths: 3, rate: 0.45 }, { upToMonths: 4, rate: 0.55 }, { upToMonths: 5, rate: 0.65 },
  { upToMonths: 6, rate: 0.70 }, { upToMonths: 7, rate: 0.75 }, { upToMonths: 8, rate: 0.80 }, { upToMonths: 9, rate: 0.85 }, { upToMonths: 10, rate: 0.90 }, { upToMonths: 11, rate: 0.95 }, { upToMonths: 12, rate: 1 },
];

const DAY = 86_400_000;
function dayNum(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
}
function addMonths(s: string, n: number): string {
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12); const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/**
 * 契約日 startOn から cancelOn（解約日）までに経過した期間の短期料率。
 * 経過日数 = cancelOn − startOn（契約日当日の解約は 0 日 = 最短の区分）。月数は「契約日の応当日」で数え、超えた分は 1 か月に切り上げ。
 */
export function shortRate(startOn: string, cancelOn: string, table: ShortRateTable = DEFAULT_SHORT_RATES): number {
  const days = dayNum(cancelOn) - dayNum(startOn);
  if (days < 0) throw new RangeError('cancelOn must not be before startOn');
  let months = 0;
  while (dayNum(addMonths(startOn, months)) < dayNum(cancelOn)) months++;
  for (const row of table) {
    if (row.upToDays !== undefined && days <= row.upToDays) return row.rate;
    if (row.upToMonths !== undefined && months <= row.upToMonths) return row.rate;
  }
  return 1;
}

/** 解約返戻金（円、切り捨て）。保険期間の終了日 endOn（含む）を過ぎた解約は返戻なし。 */
export function refundOnCancel(annualPremium: number, startOn: string, endOn: string, cancelOn: string, table: ShortRateTable = DEFAULT_SHORT_RATES): { refund: number; retained: number; rate: number } {
  if (!Number.isSafeInteger(annualPremium) || annualPremium < 0) throw new RangeError('annualPremium must be a non-negative integer');
  if (dayNum(endOn) < dayNum(startOn)) throw new RangeError('endOn must not be before startOn');
  if (dayNum(cancelOn) > dayNum(endOn) + 1) throw new RangeError('cancelOn is after the end of the policy');
  const rate = shortRate(startOn, cancelOn, table);
  const retained = Math.min(annualPremium, Math.ceil(annualPremium * rate - 1e-9));
  return { refund: annualPremium - retained, retained, rate };
}

export type Claims = { threeDown?: number; oneDown?: number; noCount?: number };
/** 次の契約の等級。1〜20 の範囲に収める。 */
export function nextGrade(grade: number, claims: Claims = {}): number {
  if (!Number.isInteger(grade) || grade < 1 || grade > 20) throw new RangeError('grade must be an integer between 1 and 20');
  const n3 = claims.threeDown ?? 0; const n1 = claims.oneDown ?? 0; const n0 = claims.noCount ?? 0;
  for (const n of [n3, n1, n0]) if (!Number.isInteger(n) || n < 0) throw new RangeError('claim counts must be non-negative integers');
  const down = n3 * 3 + n1;
  const g = down > 0 ? grade - down : n0 > 0 ? grade : grade + 1;
  return Math.min(20, Math.max(1, g));
}

/** 基準保険料 × 係数（割引は 1 未満、割増は 1 超）。最後に 1 回だけ端数処理。 */
export function premium(base: number, factors: readonly number[], rounding: 'floor' | 'round' | 'ceil' = 'floor'): number {
  if (!Number.isSafeInteger(base) || base < 0) throw new RangeError('base must be a non-negative integer');
  let x = base;
  for (const f of factors) { if (!(f >= 0) || !Number.isFinite(f)) throw new RangeError('factors must be non-negative numbers'); x *= f; }
  const eps = 1e-7;
  return rounding === 'floor' ? Math.floor(x + eps) : rounding === 'ceil' ? Math.ceil(x - eps) : Math.round(x);
}
