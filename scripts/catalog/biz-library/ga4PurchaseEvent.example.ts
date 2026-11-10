import { buildGa4Purchase, type Purchase } from './ga4PurchaseEvent';

export function run(order: Purchase) {
  return { measurement: buildGa4Purchase(order), withoutConsent: buildGa4Purchase({ ...order, analyticsAllowed: false }) };
}
