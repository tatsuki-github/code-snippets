/**
 * 減価償却の計算（日本の税法上の定額法・定率法。年別の償却額と期末の帳簿価額）。外部ライブラリ不要。
 * 金額は円の整数。端数は切り捨て、最終年度は備忘価額 1 円を残す。
 * 定率法は「償却保証額」と「改定償却率」への切り替えまで再現する。保証率は国税庁の耐用年数表の値を渡す。
 */
export class DepreciationError extends Error {}
export type DepreciationRow = { year: number; depreciation: number; bookValue: number; method: 'straight' | 'declining' | 'revised' };
export type DepreciationOptions = {
  cost: number; // 取得価額（円）
  usefulLife: number; // 法定耐用年数（年）
  /** 初年度に事業の用に供した月数（1〜12）。既定 12 */
  firstYearMonths?: number;
};
const MEMO = 1; // 備忘価額

function check(o: DepreciationOptions): number {
  if (!Number.isInteger(o.cost) || o.cost <= MEMO) throw new DepreciationError('取得価額は 2 円以上の整数にしてください');
  if (!Number.isInteger(o.usefulLife) || o.usefulLife < 2 || o.usefulLife > 100) throw new DepreciationError('耐用年数は 2〜100 の整数にしてください');
  const m = o.firstYearMonths ?? 12;
  if (!Number.isInteger(m) || m < 1 || m > 12) throw new DepreciationError('firstYearMonths は 1〜12 にしてください');
  return m;
}
const round3 = (x: number) => Math.round(x * 1000) / 1000;

/** 定額法の償却率（1 / 耐用年数 を小数 3 桁へ。国税庁の表と同じ）。 */
export const straightRate = (usefulLife: number) => round3(1 / usefulLife);
/** 定率法の償却率（倍率 / 耐用年数。200% 定率法なら 2 / 耐用年数）。 */
export const decliningRate = (usefulLife: number, multiplier = 2) => round3(multiplier / usefulLife);

/** 定額法（平成 19 年 4 月以降の取得）: 取得価額 × 償却率。初年度は月割り。帳簿価額が備忘価額 1 円になる年は残りを 1 円残して償却 */
export function straightLine(o: DepreciationOptions): DepreciationRow[] {
  const first = check(o);
  const rate = straightRate(o.usefulLife);
  const full = Math.floor(o.cost * rate);
  const rows: DepreciationRow[] = [];
  let book = o.cost;
  for (let year = 1; book > MEMO; year++) {
    let dep = year === 1 ? Math.floor((full * first) / 12) : full;
    if (book - dep <= MEMO || year > o.usefulLife + 1) dep = book - MEMO;
    book -= dep;
    rows.push({ year, depreciation: dep, bookValue: book, method: 'straight' });
  }
  return rows;
}

/**
 * 定率法（200% なら multiplier=2。平成 19〜23 年取得の 250% は 2.5）。
 * guaranteeRate: 国税庁の表の保証率（例: 耐用年数 5 年・200% は 0.108）。償却保証額 = 取得価額 × 保証率。
 * 調整前償却額（期首の帳簿価額 × 償却率）が保証額を下回った年から、改定取得価額 × 改定償却率（= 1 / 残り年数）へ切り替える。
 */
export function decliningBalance(o: DepreciationOptions & { guaranteeRate: number; multiplier?: number }): DepreciationRow[] {
  const first = check(o);
  if (!(o.guaranteeRate > 0 && o.guaranteeRate < 1)) throw new DepreciationError('guaranteeRate は 0〜1 の小数にしてください（国税庁の耐用年数表の保証率）');
  const rate = decliningRate(o.usefulLife, o.multiplier ?? 2);
  const guarantee = Math.floor(o.cost * o.guaranteeRate);
  const rows: DepreciationRow[] = [];
  let book = o.cost;
  let revisedBase: number | null = null;
  let revisedRate = 0;
  for (let year = 1; book > MEMO; year++) {
    let dep: number;
    let method: DepreciationRow['method'] = 'declining';
    if (revisedBase === null) {
      const before = Math.floor(book * rate);
      if (before >= guarantee) {
        dep = year === 1 ? Math.floor((before * first) / 12) : before;
      } else {
        const remaining = Math.max(1, o.usefulLife - (year - 1));
        revisedBase = book;
        revisedRate = Math.ceil((1 / remaining) * 1000) / 1000;
        dep = Math.floor(revisedBase * revisedRate);
        method = 'revised';
      }
    } else {
      dep = Math.floor(revisedBase * revisedRate);
      method = 'revised';
    }
    if (book - dep <= MEMO || year > o.usefulLife + 1) dep = book - MEMO;
    book -= dep;
    rows.push({ year, depreciation: dep, bookValue: book, method });
  }
  return rows;
}
