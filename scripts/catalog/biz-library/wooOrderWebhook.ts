import { verifyHmacSha256, type WebhookBody } from './webhookSignature';

export async function readWooOrderNotification(
  body: WebhookBody, signature: string | null, topic: string | null, secret: string,
) {
  if (!await verifyHmacSha256(body, secret, signature, 'base64')) return { kind: 'unauthorized' } as const;
  if (topic !== 'order.created' && topic !== 'order.updated') return { kind: 'ignored' } as const;
  const text = typeof body === 'string' ? body : new TextDecoder('utf-8', { fatal: true }).decode(body);
  const order = JSON.parse(text) as { id?: unknown };
  if (typeof order?.id !== 'number' || !Number.isSafeInteger(order.id) || order.id < 1) {
    throw new TypeError('Invalid WooCommerce order ID');
  }
  return { kind: 'refetch', orderId: order.id } as const;
}
