/** 管理画面・課金まわりで使う粗利計算の純関数 */

export const DEFAULT_GROSS_PROFIT_MARGIN_PCT = 35;

export function normalizeMarginPct(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.min(100, Math.max(0, n));
}

/** 原価 USD に粗利を上乗せした販売価格 USD を返す */
export function applyGrossProfitMarginUsd(costUsd: number, marginPct: number): number {
  if (!Number.isFinite(costUsd) || costUsd <= 0) return 0;
  if (!Number.isFinite(marginPct) || marginPct <= 0) return costUsd;
  const ratio = 1 - marginPct / 100;
  if (ratio <= 0) return costUsd;
  return costUsd / ratio;
}
