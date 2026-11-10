import { reconcileStripePayout, type StripePayoutPart } from './stripePayoutBalance';

export function run(s: { payout: { amount: number; currency: string }; transactions: StripePayoutPart[] }) {
  return {
    full: reconcileStripePayout(s.payout, s.transactions),
    offByOne: reconcileStripePayout({ ...s.payout, amount: s.payout.amount + 1 }, s.transactions),
  };
}
