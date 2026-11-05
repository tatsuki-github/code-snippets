import {normalizeMarginPct,applyGrossProfitMarginUsd,DEFAULT_GROSS_PROFIT_MARGIN_PCT} from './grossProfitMarginMath';
export const margin=normalizeMarginPct('35') ?? DEFAULT_GROSS_PROFIT_MARGIN_PCT;
export const price=applyGrossProfitMarginUsd(65,margin);
