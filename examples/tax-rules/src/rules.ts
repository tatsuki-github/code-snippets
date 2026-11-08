import { allocate, divideRound, money, type Rounding } from './lib/money';
import { summarizeInvoice } from './lib/jpTax';
import { splitByVersion, valueAt, versionAt, type Timeline } from './lib/effectiveDated';

/** 設定の種類ごとの値の形と検証。保存・提案の入口で必ず通す(税率 150 や、軽減が標準を上回る設定を弾く)。 */
export type Consumption = { standard: number; reduced: number; rounding: 'floor' | 'round' | 'ceil' };
export type Insurance = { health: number; pension: number }; // 万分率(991 = 9.91%)
export type Kind = 'consumption' | 'insurance';
export type Timelines = { consumption: Timeline<Consumption>; insurance: Timeline<Insurance> };

export function parseValue(kind: Kind, v: unknown): Consumption | Insurance {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  const int = (x: unknown, min: number, max: number) => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
  if (kind === 'consumption') {
    if (!int(o.standard, 0, 100) || !int(o.reduced, 0, 100) || !['floor', 'round', 'ceil'].includes(o.rounding as string)) throw new RangeError('consumption: standard / reduced は 0〜100 の整数、rounding は floor / round / ceil');
    if ((o.reduced as number) > (o.standard as number)) throw new RangeError('consumption: 軽減税率が標準税率を上回っています');
    return { standard: o.standard as number, reduced: o.reduced as number, rounding: o.rounding as Consumption['rounding'] };
  }
  if (!int(o.health, 0, 3000) || !int(o.pension, 0, 3000)) throw new RangeError('insurance: health / pension は 0〜3000(万分率)の整数');
  return { health: o.health as number, pension: o.pension as number };
}

export type Used = { kind: Kind; validFrom: string };
export type Computation = { result: Record<string, any>; total: number; tax: number; used: Used[]; from: string; to: string };
const JPY = 'JPY';
const uniq = (u: Used[]) => [...new Map(u.map((x) => [`${x.kind}@${x.validFrom}`, x])).values()];

export type InvoiceInput = { supplyDate: string; lines: { amount: number; category: 'standard' | 'reduced' | 'exempt' }[] };
export type SubscriptionInput = { from: string; to: string; amount: number; category: 'standard' | 'reduced' };
export type InsuranceInput = { month: string; remuneration: number };

/** 請求書: 税率は「請求日」ではなく取引日(資産の譲渡等の時)の版で決める。 */
export function computeInvoice(tl: Timelines, i: InvoiceInput): Computation {
  const ver = versionAt(tl.consumption, i.supplyDate);
  if (!ver) throw new RangeError(`${i.supplyDate} に有効な消費税の設定がありません`);
  const rates = ver.value;
  const s = summarizeInvoice(i.lines.map((l) => ({ amount: l.amount, rate: l.category === 'exempt' ? 0 : l.category === 'reduced' ? rates.reduced : rates.standard })), { rounding: rates.rounding as Rounding });
  return { result: { byRate: s.byRate, subtotal: s.subtotal, tax: s.tax, total: s.total }, total: s.total, tax: s.tax, used: [{ kind: 'consumption', validFrom: ver.validFrom }], from: i.supplyDate, to: i.supplyDate };
}
/** 期間にまたがる継続的な料金: 期間の金額を日数で按分し、区間ごとにその区間の版の税率で計算する(端数は最大剰余法で合計が合う)。 */
export function computeSubscription(tl: Timelines, i: SubscriptionInput): Computation {
  const segs = splitByVersion(tl.consumption, i.from, i.to);
  const parts = allocate(money(i.amount, JPY), segs.map((s) => s.days));
  const lines = segs.map((s, k) => ({ amount: parts[k]!.amount, rate: i.category === 'reduced' ? s.version.value.reduced : s.version.value.standard }));
  const rounding = segs[segs.length - 1]!.version.value.rounding as Rounding;
  const sum = summarizeInvoice(lines, { rounding });
  return {
    result: { segments: segs.map((s, k) => ({ from: s.from, to: s.to, days: s.days, rate: lines[k]!.rate, amount: lines[k]!.amount })), byRate: sum.byRate, subtotal: sum.subtotal, tax: sum.tax, total: sum.total },
    total: sum.total, tax: sum.tax, used: uniq(segs.map((s) => ({ kind: 'consumption' as const, validFrom: s.version.validFrom }))), from: i.from, to: i.to,
  };
}
/**
 * 社会保険料(簡易): 総額は四捨五入、被保険者の負担分は折半して「50 銭以下切り捨て・50 銭超切り上げ」(五捨六入)、事業主は残り。
 * 料率はその月の初日に有効な版を使う。
 */
export function computeInsurance(tl: Timelines, i: InsuranceInput): Computation {
  const date = `${i.month}-01`;
  const rates = valueAt(tl.insurance, date);
  const ver = versionAt(tl.insurance, date)!;
  const part = (bp: number) => {
    const total = divideRound(i.remuneration * bp, 10_000, 'round');
    const employee = divideRound(i.remuneration * bp, 20_000, 'halfDown');
    return { total, employee, employer: total - employee };
  };
  const health = part(rates.health), pension = part(rates.pension);
  const employee = health.employee + pension.employee, employer = health.employer + pension.employer;
  return { result: { health, pension, employee, employer, total: employee + employer }, total: employee + employer, tax: 0, used: [{ kind: 'insurance', validFrom: ver.validFrom }], from: date, to: date };
}
