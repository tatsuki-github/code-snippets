import { verifySquareWebhook } from './squareWebhook';

export async function run(s: { body: string; signature: string; secret: string; url: string }) {
  return {
    accepted: await verifySquareWebhook(s.body, s.signature, s.secret, s.url),
    differentUrl: await verifySquareWebhook(s.body, s.signature, s.secret, s.url + '/'),
    changedBytes: await verifySquareWebhook(new TextEncoder().encode(s.body + '\n'), s.signature, s.secret, s.url),
  };
}
