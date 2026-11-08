import { createCheckoutSession, createRefund } from './lib/stripeApi';

/** 決済事業者との境界。本番は Stripe、テストは偽物に差し替える。 */
export interface Payments {
  createCheckout(o: { orderId: string; orderNumber: string; amount: number; email: string; successUrl: string; cancelUrl: string; expiresAtSec: number; idempotencyKey: string }): Promise<{ sessionId: string; url: string }>;
  refund(o: { paymentIntent: string; amount?: number; idempotencyKey: string }): Promise<{ refundId: string }>;
}
/** Stripe 版。明細は「ご注文 EC-0001」の 1 行にまとめる(割引・送料・税率別の内訳は自社の注文データで管理する)。 */
export const stripePayments = (apiKey: string): Payments => ({
  async createCheckout(o) {
    const s = await createCheckoutSession({
      apiKey, mode: 'payment', priceData: { currency: 'jpy', unitAmount: o.amount, name: `ご注文 ${o.orderNumber}` }, quantity: 1,
      successUrl: o.successUrl, cancelUrl: o.cancelUrl, customerEmail: o.email, clientReferenceId: o.orderId, expiresAt: o.expiresAtSec, metadata: { orderId: o.orderId }, idempotencyKey: o.idempotencyKey, // 通信の再試行で決済セッションが二重にできないように
    });
    return { sessionId: s.id, url: s.url };
  },
  async refund(o) {
    const r = await createRefund({ apiKey, paymentIntent: o.paymentIntent, amount: o.amount, idempotencyKey: o.idempotencyKey });
    return { refundId: r.id };
  },
});
