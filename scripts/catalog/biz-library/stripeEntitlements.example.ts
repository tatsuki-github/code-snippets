import { diffStripeEntitlementKeys, listStripeEntitlementKeys } from './stripeEntitlements';

const active = await listStripeEntitlementKeys('cus_demo', {
  apiKey: 'fixture-key',
  fetchImpl: async () => Response.json({ object: 'list', data: [{ id: 'ent_1', lookup_key: 'reports' }], has_more: false }),
});
console.log(diffStripeEntitlementKeys(['legacy'], active));
