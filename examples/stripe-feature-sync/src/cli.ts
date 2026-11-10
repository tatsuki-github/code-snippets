import { readFile } from 'node:fs/promises';
import { diffStripeEntitlementKeys, listStripeEntitlementKeys } from './lib/stripeEntitlements';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const cursors: (string | null)[] = [];
  const active = await listStripeEntitlementKeys(input.customer, {
    apiKey: 'fixture-key',
    fetchImpl: async (url, request) => {
      const target = new URL(url);
      if (target.origin !== 'https://api.stripe.com' || target.pathname !== '/v1/entitlements/active_entitlements'
        || target.searchParams.get('customer') !== input.customer || request.method !== 'GET') throw new Error('unexpected Stripe request');
      cursors.push(target.searchParams.get('starting_after'));
      const page = input.pages[cursors.length - 1];
      if (!page) throw new Error('unexpected Stripe page');
      return Response.json(page);
    },
  });
  return { ...diffStripeEntitlementKeys(input.previous, active), cursors };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
