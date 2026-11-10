import { stripeRequest } from './stripeApi';

type StripeOptions = Pick<Parameters<typeof stripeRequest>[3], 'apiKey' | 'apiVersion' | 'fetchImpl'>;
export type StripeEntitlementDiff = { active: string[]; added: string[]; removed: string[] };

/** Webhook の要約をトリガーに、顧客の現在の有効機能を最後のページまで取得する。 */
export async function listStripeEntitlementKeys(customerId: string, o: StripeOptions): Promise<string[]> {
  if (typeof customerId !== 'string' || !/^cus_[a-zA-Z0-9]+$/.test(customerId) || !o.apiKey) {
    throw new TypeError('a Stripe customer ID and API key are required');
  }
  const keys = new Set<string>();
  const seen = new Set<string>();
  let startingAfter: string | undefined;
  for (let pageNumber = 0; pageNumber < 100; pageNumber++) {
    const page = await stripeRequest<{ object?: string; data?: { id: string; lookup_key: string }[]; has_more?: boolean }>(
      'GET', '/v1/entitlements/active_entitlements', { customer: customerId, limit: 100, starting_after: startingAfter }, o,
    );
    if (page.object !== 'list' || !Array.isArray(page.data) || typeof page.has_more !== 'boolean') {
      throw new TypeError('invalid Stripe entitlement page');
    }
    for (const entry of page.data) {
      if (typeof entry?.id !== 'string' || !entry.id || seen.has(entry.id)
        || typeof entry.lookup_key !== 'string' || !entry.lookup_key.trim()) {
        throw new TypeError('invalid or repeated Stripe entitlement');
      }
      seen.add(entry.id);
      keys.add(entry.lookup_key);
    }
    if (!page.has_more) return [...keys].sort();
    startingAfter = page.data.at(-1)?.id;
    if (!startingAfter) throw new TypeError('missing Stripe entitlement cursor');
  }
  throw new RangeError('Stripe entitlement list exceeded 100 pages');
}

/** Stripe 管理分の機能キー集合だけを比較する。 */
export function diffStripeEntitlementKeys(previous: readonly string[], current: readonly string[]): StripeEntitlementDiff {
  for (const keys of [previous, current]) {
    if (!Array.isArray(keys) || keys.some((key) => typeof key !== 'string' || !key.trim())) throw new TypeError('invalid feature keys');
  }
  const before = new Set(previous);
  const after = new Set(current);
  const active = [...after].sort();
  return { active, added: active.filter((key) => !before.has(key)), removed: [...before].filter((key) => !after.has(key)).sort() };
}
