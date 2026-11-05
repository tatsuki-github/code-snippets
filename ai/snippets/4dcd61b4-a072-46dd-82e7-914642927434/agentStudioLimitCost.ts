/** Notify when usage reaches this fraction of the monthly cap (JPY). */
export const LIMIT_APPROACH_RATIO = 0.8;

export function usdToJpy(usd: number, rateUsdJpy: number | null | undefined): number | null {
  if (rateUsdJpy == null || !Number.isFinite(rateUsdJpy) || rateUsdJpy <= 0) return null;
  if (!Number.isFinite(usd)) return null;
  const raw = usd * rateUsdJpy;
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.ceil(raw);
}

export function formatCostFromUsd(usd: number, rateUsdJpy: number | null | undefined): string {
  const jpy = usdToJpy(usd, rateUsdJpy);
  if (jpy != null) return `¥${jpy.toLocaleString()}`;
  return `$${usd.toFixed(2)}`;
}

const LOG_USD_DECIMALS = 5;

/** Workspace logs: prefer JPY (ceil); otherwise USD with 5 dp / scientific for tiny amounts. */
export function formatLogCostFromUsd(usd: number, rateUsdJpy: number | null | undefined): string {
  const jpy = usdToJpy(usd, rateUsdJpy);
  if (jpy != null) return `¥${jpy.toLocaleString()}`;

  if (!Number.isFinite(usd)) return '-';
  if (usd === 0) {
    return `$${(0).toFixed(LOG_USD_DECIMALS)}`;
  }
  const roundedAt5 = Number(usd.toFixed(LOG_USD_DECIMALS));
  const body = roundedAt5 === 0 ? usd.toExponential(2) : usd.toFixed(LOG_USD_DECIMALS);
  return `$${body}`;
}

export type LimitUsageStatus = 'unlimited' | 'ok' | 'approaching' | 'exceeded' | 'unknown';

export function evaluateLimitUsage(
  usageUsd: number,
  limitYen: number | null,
  rateUsdJpy: number | null | undefined
): LimitUsageStatus {
  if (limitYen == null || limitYen <= 0) return 'unlimited';
  const usageYen = usdToJpy(usageUsd, rateUsdJpy);
  if (usageYen == null) return 'unknown';
  if (usageYen >= limitYen) return 'exceeded';
  if (usageYen >= limitYen * LIMIT_APPROACH_RATIO) return 'approaching';
  return 'ok';
}
