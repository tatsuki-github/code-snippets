export type ParseYearMonthBodyResult =
  | { ok: true; year: number; month: number }
  | { ok: false; kind: 'invalid_range' };

export function parseYearMonthFromBody(body: {
  year?: number | string;
  month?: number | string;
}): ParseYearMonthBodyResult {
  const year = body?.year != null ? parseInt(String(body.year), 10) : NaN;
  const month = body?.month != null ? parseInt(String(body.month), 10) : NaN;
  if (Number.isNaN(year) || Number.isNaN(month) || month < 1 || month > 12) {
    return { ok: false, kind: 'invalid_range' };
  }
  return { ok: true, year, month };
}

export type ClosingMonthEligibility =
  | { ok: true }
  | { ok: false; currentYear: number; currentMonth: number };

/** 料金確定: 当月・未来月は不可（先月まで）。now はテスト用に注入可能。 */
export function validateClosingMonthIsBeforeCurrent(
  year: number,
  month: number,
  now: Date
): ClosingMonthEligibility {
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (year > currentYear || (year === currentYear && month >= currentMonth)) {
    return { ok: false, currentYear, currentMonth };
  }
  return { ok: true };
}

export function formatConfirmCostDateStr(year: number, month: number): string {
  return `${year}${String(month).padStart(2, '0')}`;
}
