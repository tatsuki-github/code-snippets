/**
 * 仕入税額控除（インボイス制度）の判定。経費精算・買掛・仕入の 1 件ごとに「消費税をいくら控除できるか」を理由つきで返す。
 * - judgeDeduction: 取引日・税込金額・税率・登録番号・書類の保存・種類（公共交通機関・出張旅費など）から、控除の根拠（basis）と控除できる割合・税額を返す
 *     qualified（適格請求書。登録番号が取引日に有効）→ 100% / small_amount（少額特例: 税込 1 万円未満、基準期間の売上 1 億円以下の事業者）→ 100%
 *     book_only（帳簿のみで可: 3 万円未満の公共交通機関・自動販売機、回収される入場券、出張旅費・日当・通勤手当）→ 100%
 *     transitional（登録のない相手からの課税仕入れの経過措置）→ 取引日で 80% / 70% / 50% / 30%（表は差し替え可）
 *     pre_invoice（2023-10-01 より前）→ 100% / nontaxable（税率 0）→ 0 / none（上のどれにも当たらない）→ 0
 * - summarizeDeduction: 判定結果を税率ごとに集計。経過措置は同じ割合の税額を合計してから 1 円未満を切り捨てる。控除対象外の税額（費用に含める分）も返す
 * - TRANSITION_DEFAULT: 経過措置の割合表。2026 年度の税制改正で 70%・50%・30% に改められた報道に合わせた既定値（要確認。差し替えは ctx.transitional）
 * 登録番号の実在・登録期間の確認（国税庁の公表サイト／Web-API）は呼び出し側の registry 関数に任せる。金額はすべて円の整数。
 */
import { parseInvoiceNumber } from './invoiceNumber';

export type Kind = 'normal' | 'publicTransport' | 'vending' | 'ticket' | 'travelAllowance' | 'commute';
/** 登録番号（13 桁）の照会。登録されていれば登録日・失効日、公表サイトで見つからなければ null、まだ照会していない（控えに無い）なら undefined。 */
export type Registry = (digits: string) => { registeredOn: string; revokedOn?: string } | null | undefined;
export type Step = { from: string; to: string; pct: number };
export type Purchase = {
  /** 取引日 'YYYY-MM-DD'。 */ date: string; /** 税込の金額（円）。 */ amount: number; /** 10 / 8 / 0（非課税・不課税）。 */ rate: 10 | 8 | 0;
  kind?: Kind; /** 領収書・請求書に書かれた登録番号（T + 13 桁）。 */ invoiceNo?: string;
  /** 請求書・領収書などを保存しているか。 */ documentSaved: boolean; /** 書類に書かれた消費税額（あれば優先）。 */ taxShown?: number;
};
export type Context = { registry?: Registry; /** 少額特例を使える事業者か（基準期間の課税売上高 1 億円以下など）。 */ smallAmount?: boolean; smallAmountUntil?: string; transitional?: readonly Step[] };
export type Basis = 'qualified' | 'small_amount' | 'book_only' | 'transitional' | 'pre_invoice' | 'nontaxable' | 'none';
export type Judgement = { basis: Basis; rate: 10 | 8 | 0; tax: number; pct: number; deductible: number; reasons: string[]; requires: string[]; /** 登録番号を registry で確認できていない。 */ unverified?: boolean };

export const INVOICE_START = '2023-10-01';
export const TRANSITION_DEFAULT: readonly Step[] = [
  { from: '2023-10-01', to: '2026-09-30', pct: 80 }, { from: '2026-10-01', to: '2028-09-30', pct: 70 },
  { from: '2028-10-01', to: '2030-09-30', pct: 50 }, { from: '2030-10-01', to: '2031-09-30', pct: 30 },
];
const REAL = /^(\d{4})-(\d{2})-(\d{2})$/;
function checkDate(s: string): void { const m = REAL.exec(s); if (!m || new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`); }
const BOOK_ONLY_ALWAYS: readonly Kind[] = ['ticket', 'travelAllowance', 'commute'];
const BOOK_ONLY_UNDER_30K: readonly Kind[] = ['publicTransport', 'vending'];

export function judgeDeduction(p: Purchase, ctx: Context = {}): Judgement {
  checkDate(p.date);
  if (!Number.isInteger(p.amount) || p.amount < 0) throw new RangeError('amount must be a non-negative integer');
  if (![10, 8, 0].includes(p.rate)) throw new RangeError('rate must be 10, 8 or 0');
  if (p.taxShown !== undefined && (!Number.isInteger(p.taxShown) || p.taxShown < 0 || p.taxShown > p.amount)) throw new RangeError('taxShown out of range');
  const tax = p.rate === 0 ? 0 : p.taxShown ?? Math.floor((p.amount * p.rate) / (100 + p.rate));
  const out = (basis: Basis, pct: number, reasons: string[], extra: Partial<Judgement> = {}): Judgement => ({ basis, rate: p.rate, tax, pct, deductible: Math.floor((tax * pct) / 100), reasons, requires: [], ...extra });
  if (p.rate === 0) return out('nontaxable', 0, ['非課税・不課税の支払い（消費税なし）']);
  if (p.date < INVOICE_START) return out('pre_invoice', 100, ['インボイス制度の開始前（区分記載請求書等保存方式）']);
  const kind = p.kind ?? 'normal'; const why: string[] = [];
  if (BOOK_ONLY_ALWAYS.includes(kind) || (BOOK_ONLY_UNDER_30K.includes(kind) && p.amount < 30000)) {
    return out('book_only', 100, [`帳簿のみで控除できる支払い（${kind}）`], { requires: ['帳簿に支払いの事実（相手・日付・金額・理由）を記載'] });
  }
  if (BOOK_ONLY_UNDER_30K.includes(kind)) why.push('3 万円以上の公共交通機関・自動販売機は帳簿のみの特例を使えない');
  if (p.invoiceNo) {
    const n = parseInvoiceNumber(p.invoiceNo);
    if (!n.valid) why.push('登録番号の形式が正しくない');
    else if (!p.documentSaved) why.push('適格請求書（領収書）を保存していない');
    else if (!ctx.registry) return out('qualified', 100, ['登録番号の形式は正しい（登録の確認はしていない）'], { unverified: true, requires: ['国税庁の公表サイトで登録を確認'] });
    else {
      const r = ctx.registry(n.digits);
      if (r === undefined) return out('qualified', 100, ['登録番号の形式は正しい（照会結果がまだ無い）'], { unverified: true, requires: ['国税庁の公表サイトで登録を確認'] });
      if (r === null) why.push('登録番号が公表されていない（未登録）');
      else if (p.date < r.registeredOn) why.push(`登録日（${r.registeredOn}）より前の取引`);
      else if (r.revokedOn && p.date >= r.revokedOn) why.push(`登録の失効日（${r.revokedOn}）以後の取引`);
      else return out('qualified', 100, ['適格請求書発行事業者への支払い']);
    }
  } else why.push('登録番号の記載が無い');
  const until = ctx.smallAmountUntil ?? '2029-09-30';
  if (ctx.smallAmount && p.amount < 10000 && p.date <= until) return out('small_amount', 100, [...why, `少額特例（税込 1 万円未満、${until} まで）`], { requires: ['帳簿に少額特例の適用を記載（書類の保存は不要）'] });
  if (!p.documentSaved) return out('none', 0, [...why, '請求書・領収書の保存が無いので経過措置も使えない']);
  const step = (ctx.transitional ?? TRANSITION_DEFAULT).find((s) => p.date >= s.from && p.date <= s.to);
  if (step) return out('transitional', step.pct, [...why, `経過措置（${step.from}〜${step.to}: ${step.pct}%）`], { requires: [`帳簿に「経過措置の適用（${step.pct}%）」と記載`, '請求書等（区分記載請求書の記載事項）を保存'] });
  return out('none', 0, [...why, '経過措置の期間外']);
}

export type Summary = { byRate: { rate: number; tax: number; deductible: number; nonDeductible: number }[]; tax: number; deductible: number; nonDeductible: number };
/** 税率ごとの集計。経過措置は割合が同じ税額を合計してから 1 円未満を切り捨てる（明細ごとの切り捨ての合計とは変わりうる）。 */
export function summarizeDeduction(items: readonly Judgement[]): Summary {
  const rates = new Map<number, { tax: number; full: number; partial: Map<number, number> }>();
  for (const j of items) {
    const r = rates.get(j.rate) ?? { tax: 0, full: 0, partial: new Map<number, number>() };
    r.tax += j.tax;
    if (j.pct >= 100) r.full += j.tax; else if (j.pct > 0) r.partial.set(j.pct, (r.partial.get(j.pct) ?? 0) + j.tax);
    rates.set(j.rate, r);
  }
  const byRate = [...rates].sort((a, b) => b[0] - a[0]).map(([rate, r]) => {
    let deductible = r.full; for (const [pct, t] of r.partial) deductible += Math.floor((t * pct) / 100);
    return { rate, tax: r.tax, deductible, nonDeductible: r.tax - deductible };
  });
  const sum = (k: 'tax' | 'deductible' | 'nonDeductible') => byRate.reduce((a, x) => a + x[k], 0);
  return { byRate, tax: sum('tax'), deductible: sum('deductible'), nonDeductible: sum('nonDeductible') };
}
