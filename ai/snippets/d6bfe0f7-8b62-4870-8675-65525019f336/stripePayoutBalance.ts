export type StripePayoutPart = {
  id: string; currency: string; type: string; amount: number; fee: number; net: number;
};

export function reconcileStripePayout(payout: { amount: number; currency: string }, transactions: readonly StripePayoutPart[]) {
  if (!Number.isSafeInteger(payout.amount) || payout.amount < 1 || !/^[a-z]{3}$/.test(payout.currency)) {
    throw new TypeError('Invalid Stripe payout');
  }
  const ids = new Set<string>();
  let total = 0n;
  for (const row of transactions) {
    if (typeof row.id !== 'string' || !row.id || ids.has(row.id) || row.currency !== payout.currency ||
        typeof row.type !== 'string' || !row.type || ['payout', 'payout_cancel', 'payout_failure'].includes(row.type) ||
        ![row.amount, row.fee, row.net].every(Number.isSafeInteger) ||
        BigInt(row.amount) - BigInt(row.fee) !== BigInt(row.net)) {
      throw new TypeError('Invalid or duplicate Stripe payout transaction');
    }
    ids.add(row.id);
    total += BigInt(row.net);
  }
  const difference = BigInt(payout.amount) - total;
  return { currency: payout.currency, count: ids.size, netMinor: total.toString(), differenceMinor: difference.toString(), matched: difference === 0n };
}
