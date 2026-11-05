/**
 * 前月確定（voucher.csv）があるときの残高。
 * 繰越 + 今月チャージ − 今月利用
 */
export function calculateRemainingVoucherWithCarryover(
  previousMonthRemaining: number,
  currentMonthVoucherAmount: number,
  currentMonthUsageYen: number
): number {
  return previousMonthRemaining + currentMonthVoucherAmount - currentMonthUsageYen;
}

/**
 * 確定CSVがないときの残高。
 * monthlyUsageYenList は選択月を含む、請求データがある各月の利用額（円）。
 */
export function calculateRemainingVoucherWithoutConfirmedCsv(
  totalVoucherAmount: number,
  monthlyUsageYenList: ReadonlyArray<number>
): number {
  const totalUsage = monthlyUsageYenList.reduce((sum, yen) => sum + yen, 0);
  return totalVoucherAmount - totalUsage;
}

/**
 * ワークスペース／グループの月次利用額がいずれかの上限に達したか。
 * usage-based の composer cookie 判定に使う。バウチャー残・バウチャー limitCost は
 * 送信ロックに使わない（402/403 とベル通知が SSOT）。
 */
export function isMonthlyCostLimitReached(
  maxWorkSpaceCost: number | null,
  maxGroupCost: number | null,
  monthlyWorkspaceCost: number,
  monthlyGroupCost: number
): boolean {
  return maxWorkSpaceCost === null && maxGroupCost === null
    ? false
    : maxWorkSpaceCost === null && maxGroupCost !== null
      ? (monthlyGroupCost ?? 0) >= (maxGroupCost ?? 0)
      : maxWorkSpaceCost !== null && maxGroupCost === null
        ? monthlyWorkspaceCost >= (maxWorkSpaceCost ?? 0)
        : (monthlyGroupCost ?? 0) >= (maxGroupCost ?? 0) ||
          monthlyWorkspaceCost >= (maxWorkSpaceCost ?? 0);
}
