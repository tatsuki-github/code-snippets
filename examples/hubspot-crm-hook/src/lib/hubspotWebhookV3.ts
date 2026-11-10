import { verifyHmacSha256, type WebhookBody } from './webhookSignature';

export type HubSpotRequest = {
  method: string; publicUri: string; rawBody: WebhookBody; timestamp: string | null; signature: string | null;
};

export function verifyHubSpotWebhookV3(input: HubSpotRequest, secret: string, now = Date.now()): Promise<boolean> {
  const { method, publicUri, rawBody, timestamp, signature } = input;
  const time = Number(timestamp);
  if (!timestamp || !/^\d+$/.test(timestamp) || !Number.isSafeInteger(time) || !Number.isFinite(now) ||
      Math.abs(now - time) > 300_000 || !/^https:\/\//.test(publicUri)) {
    return Promise.resolve(false);
  }
  const uri = publicUri.replace(/%(?:3a|2f|3f|40|21|24|27|28|29|2a|2c|3b)/gi, decodeURIComponent);
  return verifyHmacSha256(rawBody, secret, signature, 'base64', { prefix: method + uri, suffix: timestamp });
}
