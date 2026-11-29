// 不動産売買の固定資産税・都市計画税の日割り精算: 納税義務者は 1 月 1 日時点の所有者（売主）なので、
// 引渡日以降の分を買主が売主に支払う。起算日（1/1 または 4/1）と日割りの基準（365 日・実日数）を選べる。自己完結。

export interface ProrationInput {
  /** 年税額（固定資産税 + 都市計画税。円） */
  annualTax: number;
  /** 引渡日（YYYY-MM-DD）。この日から買主の負担 */
  settlementDate: string;
  /** 起算日: 'jan1'（1/1 起算・関東式）または 'apr1'（4/1 起算・関西式） */
  basis?: "jan1" | "apr1";
  /** 日割りの分母: 'actual'（その年の実日数 365/366）または '365'（常に 365） */
  dayCount?: "actual" | "365";
}

export interface ProrationResult {
  /** 起算日（その年度の開始日） */
  periodStart: string;
  /** 次の起算日の前日（その年度の最終日） */
  periodEnd: string;
  totalDays: number;
  sellerDays: number;
  buyerDays: number;
  sellerShare: number;
  /** 買主が売主に支払う精算金（引渡日以降の分） */
  buyerPays: number;
}

export class ProrationError extends Error {}

const DAY = 86_400_000;
function parse(s: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s))
    throw new ProrationError(`日付は YYYY-MM-DD で指定してください: ${s}`);
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s)
    throw new ProrationError(`実在しない日付です: ${s}`);
  return d;
}
const iso = (d: Date): string => d.toISOString().slice(0, 10);

export function prorateTax(input: ProrationInput): ProrationResult {
  if (!Number.isInteger(input.annualTax) || input.annualTax < 0)
    throw new ProrationError("annualTax は 0 以上の整数（円）");
  const settle = parse(input.settlementDate);
  const basis = input.basis ?? "jan1";
  const month = basis === "jan1" ? 0 : 3;
  let startYear = settle.getUTCFullYear();
  if (settle.getTime() < Date.UTC(startYear, month, 1)) startYear -= 1; // 4/1 起算で 1〜3 月の引渡しは前年度
  const start = new Date(Date.UTC(startYear, month, 1));
  const nextStart = new Date(Date.UTC(startYear + 1, month, 1));
  const periodDays = Math.round((nextStart.getTime() - start.getTime()) / DAY);
  const totalDays = input.dayCount === "365" ? 365 : periodDays;
  const sellerDays = Math.min(
    totalDays,
    Math.round((settle.getTime() - start.getTime()) / DAY),
  );
  const buyerDays = totalDays - sellerDays;
  // 買主の分を先に円未満切り捨て（売主の分は残り）
  const buyerPays = Math.floor((input.annualTax * buyerDays) / totalDays);
  return {
    periodStart: iso(start),
    periodEnd: iso(new Date(nextStart.getTime() - DAY)),
    totalDays,
    sellerDays,
    buyerDays,
    sellerShare: input.annualTax - buyerPays,
    buyerPays,
  };
}
