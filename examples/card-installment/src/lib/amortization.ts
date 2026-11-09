/**
 * 分割払い・ローン・リボ払いの返済予定表（クレジットカード・割賦・オートローン・リース）。
 * - buildSchedule: 元利均等（毎回同じ額）・元金均等（元金を毎回同じ額）。残価（最終回に据え置く額）つき。最終回で端数を調整して残高をちょうど 0 にする
 * - revolvingSchedule: 定額リボ（毎月の支払額が一定。手数料は残高にかかる）。支払額が手数料以下だと終わらないので例外
 * - apr: 実質年率（月ごとの内部収益率 × 12。割賦販売法の表示の慣行）
 * 利息は 月利 = 年率 ÷ 12 を整数で計算し、1 回ごとに端数処理（既定は切り捨て）。日割りの利息は別途。金額は円の整数。
 */
export type Rounding = 'floor' | 'round' | 'ceil';
export type Row = { no: number; payment: number; principal: number; interest: number; balance: number };

const assertInt = (n: number, what: string, min = 0) => { if (!Number.isSafeInteger(n) || n < min) throw new RangeError(`${what} must be an integer >= ${min}`); };
function ppmOf(annualRate: number): bigint {
  if (!Number.isFinite(annualRate) || annualRate < 0 || annualRate > 5) throw new RangeError('annualRate must be between 0 and 5');
  return BigInt(Math.round(annualRate * 1_000_000));
}
/** 残高 × 年率 ÷ 12 を整数で。端数処理は mode。 */
function interestOf(balance: number, ppm: bigint, mode: Rounding): number {
  const num = BigInt(balance) * ppm;
  const den = 12_000_000n;
  const q = num / den; const r = num % den;
  if (r === 0n) return Number(q);
  if (mode === 'floor') return Number(q);
  if (mode === 'ceil') return Number(q + 1n);
  return Number(r * 2n >= den ? q + 1n : q);
}

/** 元利均等の毎回の支払額（実数。残価 balloon は最終回に残る元本）。 */
export function monthlyPayment(principal: number, annualRate: number, months: number, balloon = 0): number {
  assertInt(principal, 'principal', 1); assertInt(months, 'months', 1); assertInt(balloon, 'balloon');
  if (balloon > principal) throw new RangeError('balloon must not exceed principal');
  const r = annualRate / 12;
  if (r === 0) return (principal - balloon) / months;
  const f = (1 + r) ** months;
  return ((principal - balloon / f) * r) / (1 - 1 / f);
}

export function buildSchedule(o: { principal: number; annualRate: number; months: number; method?: 'level' | 'principal'; rounding?: Rounding; balloon?: number }): Row[] {
  const { principal, annualRate, months } = o;
  const balloon = o.balloon ?? 0;
  const mode = o.rounding ?? 'floor';
  assertInt(principal, 'principal', 1); assertInt(months, 'months', 1); assertInt(balloon, 'balloon');
  if (balloon > principal) throw new RangeError('balloon must not exceed principal');
  const ppm = ppmOf(annualRate);
  const rows: Row[] = [];
  let balance = principal;
  const level = Math.ceil(monthlyPayment(principal, annualRate, months, balloon) - 1e-9);
  const equalPrincipal = Math.floor((principal - balloon) / months);
  for (let no = 1; no <= months; no++) {
    const interest = interestOf(balance, ppm, mode);
    let pr: number;
    if (no === months) pr = balance; // 最終回: 残りの元本（残価を含む）をすべて
    else if ((o.method ?? 'level') === 'level') pr = Math.max(0, Math.min(level - interest, balance - balloon));
    else pr = Math.min(equalPrincipal, balance - balloon);
    balance -= pr;
    rows.push({ no, payment: pr + interest, principal: pr, interest, balance });
  }
  return rows;
}

/** 定額リボ: 毎月 payment（手数料込み）を払う。最終回は残りだけ。手数料以下の支払額は終わらないので例外。 */
export function revolvingSchedule(o: { balance: number; annualRate: number; payment: number; rounding?: Rounding; maxMonths?: number }): Row[] {
  assertInt(o.balance, 'balance', 1); assertInt(o.payment, 'payment', 1);
  const ppm = ppmOf(o.annualRate);
  const mode = o.rounding ?? 'floor';
  const max = o.maxMonths ?? 600;
  const rows: Row[] = [];
  let balance = o.balance;
  for (let no = 1; balance > 0; no++) {
    if (no > max) throw new RangeError('schedule does not finish within maxMonths');
    const interest = interestOf(balance, ppm, mode);
    if (o.payment <= interest) throw new RangeError('payment must exceed the monthly fee (the balance would never decrease)');
    const pay = Math.min(o.payment, balance + interest);
    const pr = pay - interest;
    balance -= pr;
    rows.push({ no, payment: pay, principal: pr, interest, balance });
  }
  return rows;
}

/** 実質年率: 借入額（受け取る額。手数料を先に引くなら引いた額）と毎月の支払いから、月ごとの内部収益率 × 12。 */
export function apr(received: number, payments: readonly number[]): number {
  assertInt(received, 'received', 1);
  if (payments.length === 0 || payments.some((p) => !Number.isSafeInteger(p) || p < 0)) throw new RangeError('payments must be non-negative integers');
  if (payments.reduce((s, p) => s + p, 0) < received) throw new RangeError('payments must cover the received amount');
  const npv = (r: number) => payments.reduce((s, p, i) => s + p / (1 + r) ** (i + 1), 0) - received;
  let lo = 0; let hi = 1;
  while (npv(hi) > 0 && hi < 1000) hi *= 2;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (npv(mid) > 0) lo = mid; else hi = mid; }
  return ((lo + hi) / 2) * 12;
}
