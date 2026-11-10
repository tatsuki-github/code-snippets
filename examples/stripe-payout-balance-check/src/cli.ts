import { readFile } from 'node:fs/promises';
import { reconcileStripePayout, type StripePayoutPart } from './lib/stripePayoutBalance';

export function run(s: { payout: { amount: number; currency: string }; transactions: StripePayoutPart[] }) {
  return {
    full: reconcileStripePayout(s.payout, s.transactions),
    offByOne: reconcileStripePayout({ ...s.payout, amount: s.payout.amount + 1 }, s.transactions),
  };
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
