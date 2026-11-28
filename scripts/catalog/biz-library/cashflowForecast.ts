/**
 * キャッシュフロー予測（入金・支払の予定から、日ごとの残高・最低残高・資金ショートの日を出す）。
 * 日付は 'YYYY-MM-DD'、金額は円の整数。入金予定は請求の支払サイト（billingTerms）から作れる。外部ライブラリ不要。
 */
export type CashEvent = { date: string; amount: number; label?: string }; // 入金は正、支払は負
export type DailyBalance = { date: string; change: number; balance: number };
export type Forecast = {
  days: DailyBalance[];
  endingBalance: number;
  lowest: { date: string; balance: number };
  /** 残高が下限（既定 0）を下回る最初の日。無ければ null */
  shortfallDate: string | null;
  /** 下限を回復するまでに足りない最大額（資金調達の目安） */
  maxShortfall: number;
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const next = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const valid = (d: string) => DATE_RE.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

export function forecastCash(o: { openingBalance: number; from: string; to: string; events: CashEvent[]; minBalance?: number }): Forecast {
  if (!valid(o.from) || !valid(o.to) || o.from > o.to) throw new RangeError('期間は実在する日付で from <= to にしてください');
  if (!Number.isFinite(o.openingBalance)) throw new RangeError('openingBalance が数値ではありません');
  const byDate = new Map<string, number>();
  for (const e of o.events) {
    if (!valid(e.date) || !Number.isFinite(e.amount)) throw new RangeError(`不正な予定です: ${JSON.stringify(e)}`);
    if (e.date < o.from) { // 期間前の予定は期首残高に含まれている前提で無視する
      continue;
    }
    byDate.set(e.date, (byDate.get(e.date) ?? 0) + e.amount);
  }
  const floor = o.minBalance ?? 0;
  const days: DailyBalance[] = [];
  let balance = o.openingBalance;
  let lowest = { date: o.from, balance: Infinity };
  let shortfallDate: string | null = null;
  let maxShortfall = 0;
  for (let d = o.from; d <= o.to; d = next(d)) {
    const change = byDate.get(d) ?? 0;
    balance += change;
    days.push({ date: d, change, balance });
    if (balance < lowest.balance) lowest = { date: d, balance };
    if (balance < floor) {
      shortfallDate ??= d;
      maxShortfall = Math.max(maxShortfall, floor - balance);
    }
  }
  return { days, endingBalance: balance, lowest, shortfallDate, maxShortfall };
}
