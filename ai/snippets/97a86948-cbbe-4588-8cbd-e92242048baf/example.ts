import { readWooOrderNotification } from './wooOrderWebhook';

export async function run(s: { body: string; signature: string; topic: string; secret: string }) {
  return {
    order: await readWooOrderNotification(s.body, s.signature, s.topic, s.secret),
    modified: await readWooOrderNotification(s.body.replace('42', '43'), s.signature, s.topic, s.secret),
  };
}
