import { isRecentWebhookTimestamp, signWebhookHmac, verifyHmacSha256, type WebhookBody } from './webhookSignature';

export async function readZoomWebhook(
  rawBody: WebhookBody, signature: string | null, timestamp: string | null, secret: string, now = Date.now(),
) {
  if (!signature?.startsWith('v0=') || !timestamp || !isRecentWebhookTimestamp(timestamp, 300, now) ||
      !await verifyHmacSha256(rawBody, secret, signature.slice(3), 'hex', { prefix: `v0:${timestamp}:` })) {
    return { kind: 'unauthorized' } as const;
  }
  const text = typeof rawBody === 'string' ? rawBody : new TextDecoder('utf-8', { fatal: true }).decode(rawBody);
  const message = JSON.parse(text) as { event?: unknown; payload?: { plainToken?: unknown } };
  if (typeof message?.event !== 'string' || !message.event) throw new TypeError('Invalid Zoom event');
  if (message.event !== 'endpoint.url_validation') return { kind: 'event', message } as const;
  const plainToken = message.payload?.plainToken;
  if (typeof plainToken !== 'string' || !plainToken) throw new TypeError('Missing Zoom plainToken');
  return { kind: 'challenge', plainToken, encryptedToken: await signWebhookHmac(plainToken, secret) } as const;
}
