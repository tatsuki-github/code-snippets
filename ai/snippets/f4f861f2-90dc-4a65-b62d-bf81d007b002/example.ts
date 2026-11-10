import { readPaddleEvent } from './paddleWebhook';

export async function run(s: { body: string; header: string; secret: string; now: number }) {
  return {
    accepted: await readPaddleEvent(s.body, s.header, s.secret, s.now),
    expired: await readPaddleEvent(s.body, s.header, s.secret, s.now + 6000),
    ambiguous: await readPaddleEvent(s.body, 'ts=1790000000;' + s.header, s.secret, s.now),
  };
}
