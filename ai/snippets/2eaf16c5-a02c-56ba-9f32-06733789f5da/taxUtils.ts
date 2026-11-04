/**
 * 消費税率計算のユーティリティ関数
 */

export function convertTaxRate(rawTax: number): number {
  if (rawTax < 1) return rawTax;
  return rawTax / 100;
}

export function calculateTaxAmount(subtotal: number, rawTax: number): number {
  const taxRate = convertTaxRate(rawTax);
  return subtotal * taxRate;
}

export function calculateTotalWithTax(subtotal: number, rawTax: number): number {
  const taxAmount = calculateTaxAmount(subtotal, rawTax);
  return subtotal + taxAmount;
}

export function calculateUsageBasedTotal(
  monthlyLicenseFee: number,
  monthlyCloudCost: number,
  monthlyVectorStoreCost: number,
  rawTax: number
): number {
  const subtotal = monthlyLicenseFee + monthlyCloudCost + monthlyVectorStoreCost;
  return calculateTotalWithTax(subtotal, rawTax);
}

export function calculateVoucherTotal(monthlyLicenseFee: number, rawTax: number): number {
  return calculateTotalWithTax(monthlyLicenseFee, rawTax);
}
