import { verifyHmacSha256, type WebhookBody } from './webhookSignature';

export function verifySquareWebhook(body: WebhookBody, signature: string | null, secret: string, registeredUrl: string) {
  const url = new URL(registeredUrl);
  if (url.protocol !== 'https:' || url.username || url.password || registeredUrl.includes('#')) {
    throw new TypeError('Invalid Square notification URL');
  }
  return verifyHmacSha256(body, secret, signature, 'base64', { prefix: registeredUrl });
}
