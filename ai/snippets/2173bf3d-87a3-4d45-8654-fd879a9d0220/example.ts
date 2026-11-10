import { verifySvixWebhook, type SvixHeaders } from './svixWebhook';

export async function run(s: { body: string; headers: SvixHeaders; secret: string; now: number }) {
  return {
    valid: await verifySvixWebhook(s.body, s.headers, s.secret, s.now),
    swapped: await verifySvixWebhook(s.body, { ...s.headers, id: 'msg_43' }, s.secret, s.now),
  };
}
