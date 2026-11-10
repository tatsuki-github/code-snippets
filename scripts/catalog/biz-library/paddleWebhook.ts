import { isRecentWebhookTimestamp, verifyHmacSha256, type WebhookBody } from './webhookSignature';

export async function readPaddleEvent(
  body: WebhookBody, header: string | null, secret: string, now = Date.now(), toleranceSec = 5,
) {
  if (!header) return null;
  const fields = header.split(';').map((part) => part.trim());
  const timestamps = fields.filter((part) => part.startsWith('ts='));
  const timestamp = timestamps[0]?.slice(3) ?? '';
  if (timestamps.length !== 1 || !isRecentWebhookTimestamp(timestamp, toleranceSec, now)) return null;
  const candidates = fields.filter((part) => part.startsWith('h1='));
  for (const field of candidates) {
    if (!await verifyHmacSha256(body, secret, field.slice(3), 'hex', { prefix: timestamp + ':' })) continue;
    const text = typeof body === 'string' ? body : new TextDecoder('utf-8', { fatal: true }).decode(body);
    const event = JSON.parse(text) as { event_id?: unknown; event_type?: unknown };
    if (typeof event?.event_id !== 'string' || !event.event_id ||
        typeof event.event_type !== 'string' || !event.event_type) throw new TypeError('Invalid Paddle event');
    return { eventId: event.event_id, type: event.event_type };
  }
  return null;
}
