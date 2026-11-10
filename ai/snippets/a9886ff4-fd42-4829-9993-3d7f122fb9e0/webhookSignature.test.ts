import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyHmacSha256, verifyLineSignature, verifySlackSignature, verifyStripeSignature } from './webhookSignature';

describe('webhookSignature', () => {
  const body = '{"id":"evt_1","text":"こんにちは"}';
  const now = 1_700_000_000_000;
  const hex = (key: string, data: string) => createHmac('sha256', key).update(data).digest('hex');
  it('Stripe: 正常・タイムスタンプ許容外・改ざん・複数 v1', async () => {
    const t = now / 1000;
    const v1 = hex('whsec', `${t}.${body}`);
    expect(await verifyStripeSignature(body, `t=${t},v1=${v1}`, 'whsec', 300, now)).toBe(true);
    expect(await verifyStripeSignature(body, `t=${t},v1=bad,v1=${v1}`, 'whsec', 300, now)).toBe(true);
    expect(await verifyStripeSignature(body, `t=${t},v1=${v1}`, 'whsec', 300, now + 301_000)).toBe(false);
    expect(await verifyStripeSignature(body + ' ', `t=${t},v1=${v1}`, 'whsec', 300, now)).toBe(false);
    expect(await verifyStripeSignature(body, `v1=${v1}`, 'whsec', 300, now)).toBe(false);
    expect(await verifyStripeSignature(body, null, 'whsec')).toBe(false);
    expect(await verifyStripeSignature(body, `t=${t},v1=${v1}`, '', 300, now)).toBe(false);
  });
  it('Slack / LINE / 汎用 HMAC', async () => {
    const ts = String(now / 1000);
    const sig = `v0=${hex('sec', `v0:${ts}:${body}`)}`;
    expect(await verifySlackSignature(body, { signature: sig, timestamp: ts }, 'sec', 300, now)).toBe(true);
    expect(await verifySlackSignature(body, { signature: sig, timestamp: ts }, 'sec', 300, now + 400_000)).toBe(false);
    expect(await verifySlackSignature(body, { signature: sig, timestamp: 'abc' }, 'sec', 300, now)).toBe(false);
    const line = createHmac('sha256', 'ch').update(body).digest('base64');
    expect(await verifyLineSignature(body, line, 'ch')).toBe(true);
    expect(await verifyLineSignature(body, line.slice(0, -2) + 'AA', 'ch')).toBe(false);
    expect(await verifyHmacSha256(body, 's', hex('s', body))).toBe(true);
    expect(await verifyHmacSha256(body, 's', hex('s', body).slice(0, -1))).toBe(false);
    expect(await verifyHmacSha256(body, 's', undefined)).toBe(false);
  });
});
