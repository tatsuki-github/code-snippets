import { readZoomWebhook } from './zoomWebhook';

export async function run(s: { body: string; signature: string; timestamp: string; secret: string; now: number }) {
  return {
    challenge: await readZoomWebhook(s.body, s.signature, s.timestamp, s.secret, s.now),
    tampered: await readZoomWebhook(s.body + ' ', s.signature, s.timestamp, s.secret, s.now),
  };
}
