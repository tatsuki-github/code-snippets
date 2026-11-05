/**
 * Model cost tiers from menu catalog pricing (`category.cost` is USD per 1K tokens).
 *
 * Tier score uses the simple average of input and output rates — same as sorting by
 * the "avg" column in internal cost sheets. Input-only or output-only would skew
 * rankings (e.g. RAG-heavy vs generation-heavy workloads); average is a stable default.
 */

export type ModelMenuCost = {
  input: number;
  output: number;
};

export type ModelCostTier = 'none' | 'low' | 'medium' | 'high' | 'xhigh';

/** USD per 1K tokens — simple mean of input and output menu rates. */
export function getModelAvgCostPer1kUsd(cost: ModelMenuCost): number {
  return (cost.input + cost.output) / 2;
}

/**
 * Tier boundaries (USD per 1K, simple avg), aligned with catalog spread:
 * micro/mini → none/low, mainstream → medium, flagship → high, pro/o1 → xhigh.
 */
const TIER_MAX_AVG_USD_PER_1K: Record<Exclude<ModelCostTier, 'xhigh'>, number> = {
  none: 0.0004,
  low: 0.002,
  medium: 0.008,
  high: 0.02,
};

export function getModelCostTier(cost: ModelMenuCost | undefined | null): ModelCostTier | null {
  if (!cost) return null;
  const { input, output } = cost;
  if (!Number.isFinite(input) || !Number.isFinite(output) || input < 0 || output < 0) {
    return null;
  }
  const avg = getModelAvgCostPer1kUsd(cost);
  if (avg < TIER_MAX_AVG_USD_PER_1K.none) return 'none';
  if (avg < TIER_MAX_AVG_USD_PER_1K.low) return 'low';
  if (avg < TIER_MAX_AVG_USD_PER_1K.medium) return 'medium';
  if (avg < TIER_MAX_AVG_USD_PER_1K.high) return 'high';
  return 'xhigh';
}

export const MODEL_COST_TIER_LABELS: Record<ModelCostTier, string> = {
  none: 'X-low',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'X-High',
};

/** Hex colors (inline style) so flow-node CSS cannot override badge tint. */
export const MODEL_COST_TIER_COLOR: Record<ModelCostTier, string> = {
  none: 'rgba(156, 163, 175, 0.3)',
  low: '#6b7280',
  medium: '#f59e0b',
  high: '#ea580c',
  xhigh: '#dc2626',
};

/** @deprecated Prefer MODEL_COST_TIER_COLOR — Tailwind text-* loses to .flow-node-container span */
export const MODEL_COST_TIER_TEXT_CLASS: Record<ModelCostTier, string> = {
  none: 'text-gray-400/30',
  low: 'text-gray-500',
  medium: 'text-amber-500',
  high: 'text-orange-600',
  xhigh: 'text-red-600',
};

/** Mirrors backend `applyGrossProfitMarginUsd` — customer price from catalog cost. */
export function applyGrossProfitMarginUsd(costUsd: number, marginPct: number): number {
  if (!Number.isFinite(costUsd) || costUsd <= 0) return 0;
  if (!Number.isFinite(marginPct) || marginPct <= 0) return costUsd;
  const ratio = 1 - marginPct / 100;
  if (ratio <= 0) return costUsd;
  return costUsd / ratio;
}

function formatYenPer1k(usdPer1k: number, rateUsdJpy: number): string {
  const yen = usdPer1k * rateUsdJpy;
  if (!Number.isFinite(yen) || yen < 0) return '-';
  const digits = yen >= 0.01 ? 2 : 3;
  return yen.toFixed(digits);
}

/** Tooltip: menu rates with workspace margin, in JPY when FX available, else USD. */
export function formatModelCostTooltip(
  cost: ModelMenuCost,
  rateUsdJpy?: number | null,
  grossProfitMarginPct?: number | null
): string {
  const margin = grossProfitMarginPct ?? 0;
  const inputUsd = applyGrossProfitMarginUsd(cost.input, margin);
  const outputUsd = applyGrossProfitMarginUsd(cost.output, margin);

  if (rateUsdJpy != null && Number.isFinite(rateUsdJpy) && rateUsdJpy > 0) {
    const inY = formatYenPer1k(inputUsd, rateUsdJpy);
    const outY = formatYenPer1k(outputUsd, rateUsdJpy);
    return `入力 ${inY}円/1K\n出力 ${outY}円/1K`;
  }
  return `入力 $${inputUsd}/1K\n出力 $${outputUsd}/1K`;
}
