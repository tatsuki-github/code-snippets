import { inspectX12PurchaseOrders } from './x12OrderEnvelope';

export function run(s: { edi: string }) {
  return inspectX12PurchaseOrders(s.edi);
}
