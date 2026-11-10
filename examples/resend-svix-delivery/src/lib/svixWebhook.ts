import { isRecentWebhookTimestamp, verifyHmacSha256, type WebhookBody } from './webhookSignature';

export type SvixHeaders = { id: string | null; timestamp: string | null; signature: string | null };

export async function verifySvixWebhook(body: WebhookBody, h: SvixHeaders, secret: string, now = Date.now()) {
  const { id, timestamp, signature } = h;
  if (!/^whsec_[A-Za-z0-9+/]+={0,2}$/.test(secret) || !id || !/^[A-Za-z0-9_-]+$/.test(id) ||
      !timestamp || !signature || !isRecentWebhookTimestamp(timestamp, 300, now)) return false;
  let key: Uint8Array;
  try {
    key = Uint8Array.from(atob(secret.slice(6)), (char) => char.charCodeAt(0));
  } catch {
    return false;
  }
  for (const candidate of signature.trim().split(/\s+/)) {
    if (candidate.startsWith('v1,') && await verifyHmacSha256(body, key, candidate.slice(3), 'base64', {
      prefix: id + '.' + timestamp + '.',
    })) return true;
  }
  return false;
}
