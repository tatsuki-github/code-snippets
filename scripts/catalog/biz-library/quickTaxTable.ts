// 速算表（超過累進の「税率 × 金額 − 控除額」）による税額計算と、相続税の総額の計算。
// 表は法改正があるため引数で渡す（下の EXAMPLE_ は動作確認用の例。最新の国税庁の表で確認すること）。自己完結。

export interface QuickRow {
  /** この金額以下の区分（最後の行は Infinity） */
  upTo: number;
  rate: number;
  /** 控除額（円） */
  deduction: number;
}

export class QuickTaxError extends Error {}

function validate(table: readonly QuickRow[]): void {
  if (table.length === 0) throw new QuickTaxError("表が空です");
  for (let i = 0; i < table.length; i++) {
    const r = table[i]!;
    if (!(r.rate >= 0) || !(r.deduction >= 0))
      throw new QuickTaxError("rate・deduction は 0 以上");
    if (i > 0 && !(r.upTo > table[i - 1]!.upTo))
      throw new QuickTaxError("upTo は昇順");
  }
  if (table[table.length - 1]!.upTo !== Infinity)
    throw new QuickTaxError("最後の行の upTo は Infinity");
}

/** 速算表で税額を出す（円未満切り捨て・マイナスは 0） */
export function quickTax(taxable: number, table: readonly QuickRow[]): number {
  validate(table);
  if (!Number.isFinite(taxable))
    throw new QuickTaxError("金額が数値ではありません");
  if (taxable <= 0) return 0;
  const row = table.find((r) => taxable <= r.upTo)!;
  return Math.max(0, Math.floor(taxable * row.rate - row.deduction));
}

/** 相続税の基礎控除 = 3,000 万円 + 600 万円 × 法定相続人の数 */
export function inheritanceBasicDeduction(
  heirCount: number,
  base = 30_000_000,
  perHeir = 6_000_000,
): number {
  if (!Number.isInteger(heirCount) || heirCount < 0)
    throw new QuickTaxError("法定相続人の数は 0 以上の整数");
  return base + perHeir * heirCount;
}

export interface TotalInheritanceTax {
  basicDeduction: number;
  /** 課税遺産総額（遺産 − 基礎控除。0 以上） */
  taxableEstate: number;
  /** 法定相続分で分けたと仮定した各人の税額 */
  perHeir: { name: string; share: number; legalAmount: number; tax: number }[];
  /** 相続税の総額（各人の仮の税額の合計） */
  total: number;
}

/**
 * 相続税の総額: 課税遺産総額を法定相続分で分けた金額に、速算表で税額を出して合計する。
 * heirs の share は法定相続分（合計 1）。実際の各人の納付額は、実際の取得割合で総額を按分し、加算・控除を加味して別途行う。
 */
export function inheritanceTaxTotal(
  estate: number,
  heirs: readonly { name: string; share: number }[],
  table: readonly QuickRow[],
): TotalInheritanceTax {
  if (heirs.length === 0) throw new QuickTaxError("法定相続人がいません");
  const sum = heirs.reduce((s, h) => s + h.share, 0);
  if (Math.abs(sum - 1) > 1e-9)
    throw new QuickTaxError(`法定相続分の合計が 1 ではありません: ${sum}`);
  const basic = inheritanceBasicDeduction(heirs.length);
  const taxable = Math.max(0, estate - basic);
  const perHeir = heirs.map((h) => {
    const legalAmount = Math.floor(taxable * h.share);
    return {
      name: h.name,
      share: h.share,
      legalAmount,
      tax: quickTax(legalAmount, table),
    };
  });
  return {
    basicDeduction: basic,
    taxableEstate: taxable,
    perHeir,
    total: perHeir.reduce((s, p) => s + p.tax, 0),
  };
}

/** 例: 相続税の速算表（動作確認用。最新の表で差し替える） */
export const EXAMPLE_INHERITANCE_TABLE: readonly QuickRow[] = [
  { upTo: 10_000_000, rate: 0.1, deduction: 0 },
  { upTo: 30_000_000, rate: 0.15, deduction: 500_000 },
  { upTo: 50_000_000, rate: 0.2, deduction: 2_000_000 },
  { upTo: 100_000_000, rate: 0.3, deduction: 7_000_000 },
  { upTo: 200_000_000, rate: 0.4, deduction: 17_000_000 },
  { upTo: 300_000_000, rate: 0.45, deduction: 27_000_000 },
  { upTo: 600_000_000, rate: 0.5, deduction: 42_000_000 },
  { upTo: Infinity, rate: 0.55, deduction: 72_000_000 },
];

/** 例: 贈与税（一般贈与財産）の速算表 */
export const EXAMPLE_GIFT_TABLE: readonly QuickRow[] = [
  { upTo: 2_000_000, rate: 0.1, deduction: 0 },
  { upTo: 3_000_000, rate: 0.15, deduction: 100_000 },
  { upTo: 4_000_000, rate: 0.2, deduction: 250_000 },
  { upTo: 6_000_000, rate: 0.3, deduction: 650_000 },
  { upTo: 10_000_000, rate: 0.4, deduction: 1_250_000 },
  { upTo: 15_000_000, rate: 0.45, deduction: 1_750_000 },
  { upTo: 30_000_000, rate: 0.5, deduction: 2_500_000 },
  { upTo: Infinity, rate: 0.55, deduction: 4_000_000 },
];
