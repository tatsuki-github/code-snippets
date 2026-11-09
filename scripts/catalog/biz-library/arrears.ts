/**
 * 滞納の遅延損害金と、入金の充当（管理費・会費・家賃・債権の回収）。
 * - lateFee: 元本 × 年率 × 遅れた日数 ÷ 年の日数。年の日数は 365 固定か、暦の年ごと（閏年は 366）。整数の演算で、端数は最後に 1 回だけ処理
 * - lateDays: 支払期限の翌日から入金日まで（期限当日の入金は 0 日）。猶予日数を超えた分だけを数える
 * - applyPayment: 民法 488〜489 条の法定充当。弁済期の古い債務から、1 つの債務の中では 費用 → 遅延損害金 → 元本 の順に充てる
 * 金額は円の整数。日付は 'YYYY-MM-DD'（日本時間の暦の日付）。損害金に損害金は付けない（複利にしない）。
 */
export type Rounding = 'floor' | 'round' | 'ceil';
export type LateFeeOptions = {
  /** 年率（0.03 = 3%）。民法の法定利率は 3%（3 年ごとに見直し）。契約・規約の定めがあればそちら */
  annualRate: number;
  /** 年の日数。365 固定、または暦の年ごと（閏年は 366）。既定は 365 */
  basis?: 365 | 'actual';
  /** 猶予日数。期限から数えてこの日数までは損害金を取らない（超えたら期限の翌日から数える）。既定 0 */
  graceDays?: number;
  /** 端数。既定は切り捨て */
  rounding?: Rounding;
};

const DAY = 86_400_000;
function dayNum(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
}
const dateOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const assertYen = (n: number, what: string) => { if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`${what} must be a non-negative integer`); };

function roundDiv(num: bigint, den: bigint, mode: Rounding): bigint {
  const q = num / den;
  const r = num % den;
  if (r === 0n) return q;
  if (mode === 'floor') return q;
  if (mode === 'ceil') return q + 1n;
  return r * 2n >= den ? q + 1n : q;
}

/** 遅れた日数。支払期限の翌日から入金日まで（当日は 0）。猶予日数以内なら 0、超えたら期限の翌日から全部を数える。 */
export function lateDays(dueOn: string, paidOn: string, graceDays = 0): number {
  if (!Number.isInteger(graceDays) || graceDays < 0) throw new RangeError('graceDays must be a non-negative integer');
  const d = dayNum(paidOn) - dayNum(dueOn);
  return d > graceDays ? d : 0;
}

/** 遅延損害金。元本 × 年率 × 日数 ÷ 年の日数（整数の演算。年をまたぐと 'actual' は年ごとに 365/366 で割る）。 */
export function lateFee(principal: number, dueOn: string, paidOn: string, o: LateFeeOptions): number {
  assertYen(principal, 'principal');
  if (!(o.annualRate >= 0) || !Number.isFinite(o.annualRate) || o.annualRate > 10) throw new RangeError('annualRate must be between 0 and 10');
  const days = lateDays(dueOn, paidOn, o.graceDays ?? 0);
  if (days === 0 || principal === 0) return 0;
  const ppm = BigInt(Math.round(o.annualRate * 1_000_000));
  const P = BigInt(principal);
  const mode = o.rounding ?? 'floor';
  if ((o.basis ?? 365) === 365) return Number(roundDiv(P * ppm * BigInt(days), 1_000_000n * 365n, mode));
  // 暦の年ごとに日数を分け、365 と 366 の最小公倍数(133590)にそろえて 1 回で丸める
  const L = 133_590n;
  const start = dayNum(dueOn) + 1; // 期限の翌日が 1 日目
  const end = dayNum(paidOn); // 入金日を含む
  let num = 0n;
  let cursor = start;
  while (cursor <= end) {
    const y = Number(dateOf(cursor).slice(0, 4));
    const yearEnd = dayNum(`${y}-12-31`);
    const seg = Math.min(end, yearEnd) - cursor + 1;
    num += P * ppm * BigInt(seg) * (L / BigInt(isLeap(y) ? 366 : 365));
    cursor += seg;
  }
  return Number(roundDiv(num, 1_000_000n * L, mode));
}

export type Debt = {
  id: string;
  dueOn: string;
  /** 残っている元本 */
  principal: number;
  /** 残っている費用（督促の郵送費など）。損害金・元本より先に充てる */
  costs?: number;
  /** 前回までに計算して、まだ払われていない損害金（持ち越し） */
  unpaidFee?: number;
  /** 損害金を計算済みの日。省略なら期限まで */
  feeFrom?: string;
};
/** 基準日までに発生している損害金（持ち越し分 + 前回計算した日の翌日から基準日まで）。猶予日数は期限からの計算にだけ使う。 */
export function accruedFee(d: Debt, asOn: string, o: LateFeeOptions): number {
  const from = d.feeFrom && dayNum(d.feeFrom) > dayNum(d.dueOn) ? d.feeFrom : d.dueOn;
  const fresh = from === d.dueOn ? lateFee(d.principal, d.dueOn, asOn, o) : lateFee(d.principal, from, asOn, { ...o, graceDays: 0 });
  return (d.unpaidFee ?? 0) + fresh;
}
export type Settlement = {
  id: string;
  paidCosts: number;
  paidFee: number;
  paidPrincipal: number;
  /** 入金日までに発生した損害金の合計（持ち越し含む） */
  feeAccrued: number;
  /** この入金のあとの残り */
  after: { principal: number; costs: number; unpaidFee: number };
};

/**
 * 入金を充当する。弁済期の古い順（同じなら id 順）に、債務ごとに 費用 → 損害金 → 元本。
 * 期限前の債務にも充当する（損害金は 0）。請求済みの月が残ったまま「前払い」になるのを防ぐため。
 * 余った金額は overpaid に返す（前払いとして扱うかは呼び出し側）。
 */
export function applyPayment(debts: readonly Debt[], payment: { amount: number; paidOn: string }, o: LateFeeOptions): { settlements: Settlement[]; applied: number; overpaid: number } {
  assertYen(payment.amount, 'amount');
  dayNum(payment.paidOn);
  const ids = new Set<string>();
  for (const d of debts) {
    if (ids.has(d.id)) throw new RangeError(`duplicate debt id: ${d.id}`);
    ids.add(d.id);
    assertYen(d.principal, 'principal');
    assertYen(d.costs ?? 0, 'costs');
    assertYen(d.unpaidFee ?? 0, 'unpaidFee');
  }
  let left = payment.amount;
  const settlements: Settlement[] = [];
  const sorted = [...debts].sort((a, b) => dayNum(a.dueOn) - dayNum(b.dueOn) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const d of sorted) {
    const feeAccrued = accruedFee(d, payment.paidOn, o);
    let costs = d.costs ?? 0;
    const paidCosts = Math.min(left, costs); left -= paidCosts; costs -= paidCosts;
    const paidFee = Math.min(left, feeAccrued); left -= paidFee;
    const paidPrincipal = Math.min(left, d.principal); left -= paidPrincipal;
    settlements.push({ id: d.id, paidCosts, paidFee, paidPrincipal, feeAccrued, after: { principal: d.principal - paidPrincipal, costs, unpaidFee: feeAccrued - paidFee } });
  }
  return { settlements, applied: payment.amount - left, overpaid: left };
}
