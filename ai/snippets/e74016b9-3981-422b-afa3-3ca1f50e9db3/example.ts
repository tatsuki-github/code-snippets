import { createCheckoutSession, encodeStripeForm, hasAccess } from './stripeApi';

console.log(encodeStripeForm({ line_items: [{ price: 'price_123', quantity: 1 }], metadata: { orderId: 'o_1' } }).join('&'));

const session = await createCheckoutSession({
  apiKey: process.env.STRIPE_SECRET_KEY ?? '',
  mode: 'subscription',
  priceId: 'price_123', // 金額はサーバー側で固定
  successUrl: 'https://app.example.com/billing/success?session_id={CHECKOUT_SESSION_ID}',
  cancelUrl: 'https://app.example.com/billing',
  clientReferenceId: 'user_123',
  idempotencyKey: 'checkout-user_123-2026-05',
});
console.log(session.url, hasAccess('past_due', { allowPastDue: true }));
