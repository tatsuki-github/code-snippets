import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isPublicHttpsUrl, isPublicIp, resolvesToPublic } from '../scripts/catalog/biz-library/safeUrl';
import { isPublicHttpUrl } from '../scripts/catalog/biz-library/scrape';
import { DEFAULT_RETRY_SCHEDULE_SEC, deliverWebhook, nextAttemptAt, signWebhook, verifyWebhookSignature, type WebhookEvent } from '../scripts/catalog/biz-library/webhookDelivery';
import { verifyStripeSignature } from '../scripts/catalog/biz-library/webhookSignature';

const event: WebhookEvent = { id: 'evt_1', type: 'order.paid', createdAt: '2026-11-09T00:00:00Z', data: { total: 5400 } };
type Call = { url: string; init: { method: string; headers: Record<string, string>; body: string; redirect: string } };
const fetchReturning = (status: number | Error, text = 'ok') => {
  const calls: Call[] = [];
  const f = async (url: string, init: Call['init'] & { signal: AbortSignal }) => {
    calls.push({ url, init });
    if (status instanceof Error) throw status;
    return { status, text: async () => text };
  };
  return { calls, f };
};

describe('safeUrl', () => {
  it('scrape から再エクスポートされた isPublicHttpUrl と同じ判定(後方互換)', () => {
    expect(isPublicHttpUrl('https://example.com/')).toBe(true);
    expect(isPublicHttpUrl('http://169.254.169.254/')).toBe(false);
  });
  it('https・ポート・資格情報の制限', () => {
    expect(isPublicHttpsUrl('https://example.com/hook')).toBe(true);
    expect(isPublicHttpsUrl('https://example.com:443/hook')).toBe(true);
    for (const u of ['http://example.com/', 'https://example.com:8443/', 'https://user:pw@example.com/', 'ftp://example.com/', 'https://localhost/', 'https://10.0.0.1/', 'https://[::1]/', 'https://metadata.google.internal/', 'not a url', '']) expect(isPublicHttpsUrl(u), u).toBe(false);
    expect(isPublicHttpsUrl('https://example.com:8443/', { allowedPorts: [8443] })).toBe(true);
    expect(isPublicHttpsUrl('https://example.com:9999/', { allowedPorts: [8443] })).toBe(false);
  });
  it('IP アドレスの判定(v4/v6)', () => {
    for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) expect(isPublicIp(ip), ip).toBe(true);
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1', '999.1.1.1', '']) expect(isPublicIp(ip), ip).toBe(false);
  });
  it('DNS 解決の結果が内部 IP なら拒否(公開名で内部へ向ける攻撃)', async () => {
    expect(await resolvesToPublic('https://hooks.example.com/', async () => ['93.184.216.34'])).toEqual({ ok: true, addresses: ['93.184.216.34'] });
    expect((await resolvesToPublic('https://evil.example.com/', async () => ['127.0.0.1'])).ok).toBe(false);
    expect((await resolvesToPublic('https://evil.example.com/', async () => ['93.184.216.34', '169.254.169.254'])).ok).toBe(false); // 1 つでも内部があれば拒否
    expect((await resolvesToPublic('https://evil.example.com/', async () => [])).ok).toBe(false);
    expect((await resolvesToPublic('https://evil.example.com/', async () => { throw new Error('ENOTFOUND'); })).ok).toBe(false);
    expect((await resolvesToPublic('https://127.0.0.1/', async () => ['93.184.216.34'])).ok).toBe(false); // そもそもの URL が不可
    let called = false;
    await resolvesToPublic('http://localhost/', async () => ((called = true), ['1.1.1.1']));
    expect(called).toBe(false); // 文字列で落とせるものは DNS を引かない
  });
});

describe('署名', () => {
  it('Stripe 互換の形式で、既存の検証関数でも検証できる', async () => {
    const body = JSON.stringify(event);
    const h = await signWebhook('whsec_x', body, 1_700_000_000);
    expect(h).toBe(`t=1700000000,v1=${createHmac('sha256', 'whsec_x').update(`1700000000.${body}`).digest('hex')}`);
    expect(await verifyStripeSignature(body, h, 'whsec_x', 300, 1_700_000_100_000)).toBe(true);
    expect(await verifyWebhookSignature('whsec_x', body, h, { nowSec: 1_700_000_100 })).toBe(true);
  });
  it('改ざん・別の秘密鍵・古い署名・壊れた形式は拒否', async () => {
    const body = JSON.stringify(event);
    const h = await signWebhook('whsec_x', body, 1_700_000_000);
    const at = { nowSec: 1_700_000_000 };
    expect(await verifyWebhookSignature('whsec_x', body + ' ', h, at)).toBe(false);
    expect(await verifyWebhookSignature('whsec_y', body, h, at)).toBe(false);
    expect(await verifyWebhookSignature('whsec_x', body, h, { nowSec: 1_700_000_301 })).toBe(false); // 再送攻撃
    expect(await verifyWebhookSignature('whsec_x', body, h, { nowSec: 1_699_999_699 })).toBe(false);
    for (const bad of [null, undefined, '', 'v1=abc', 't=1,v1=zz', `${h},extra`, h.toUpperCase()]) expect(await verifyWebhookSignature('whsec_x', body, bad, at), String(bad)).toBe(false);
    await expect(signWebhook('', body, 1)).rejects.toThrow(RangeError);
  });
});

describe('再試行の間隔', () => {
  it('回数ごとに伸び、使い切ったら null。ゆらぎは ±10%', () => {
    const fixed = { random: () => 0.5 };
    expect(DEFAULT_RETRY_SCHEDULE_SEC).toHaveLength(6);
    expect([1, 2, 3, 4, 5, 6].map((a) => nextAttemptAt(a, 0, fixed))).toEqual([60_000, 300_000, 1_800_000, 7_200_000, 21_600_000, 86_400_000]);
    expect(nextAttemptAt(7, 0, fixed)).toBeNull();
    expect(nextAttemptAt(1, 1000, { random: () => 0 })).toBe(1000 + 54_000);
    expect(nextAttemptAt(1, 1000, { random: () => 1 })).toBe(1000 + 66_000);
    expect(nextAttemptAt(2, 0, { schedule: [5, 10], random: () => 0.5 })).toBe(10_000);
    expect(nextAttemptAt(3, 0, { schedule: [5, 10] })).toBeNull();
    for (const bad of [0, -1, 1.5, NaN]) expect(() => nextAttemptAt(bad, 0)).toThrow(RangeError);
  });
});

describe('deliverWebhook', () => {
  const base = { url: 'https://shop.example.com/hooks', secret: 'whsec_x', event, nowMs: 1_700_000_000_000 };
  it('成功: 署名・ID・リダイレクト非追従のヘッダーで POST する', async () => {
    const f = fetchReturning(200);
    const r = await deliverWebhook({ ...base, fetchImpl: f.f });
    expect(r).toMatchObject({ ok: true, status: 200, retryable: false });
    const c = f.calls[0]!;
    expect([c.url, c.init.method, c.init.redirect]).toEqual([base.url, 'POST', 'manual']);
    expect(c.init.headers['x-webhook-id']).toBe('evt_1');
    expect(c.init.headers['x-webhook-timestamp']).toBe('1700000000');
    expect(await verifyWebhookSignature('whsec_x', c.init.body, c.init.headers['x-webhook-signature'], { nowSec: 1_700_000_000 })).toBe(true);
    expect(JSON.parse(c.init.body)).toEqual(event);
  });
  it.each([[500, true], [502, true], [429, true], [408, true], [400, false], [401, false], [404, false], [410, false], [301, false], [302, false]])('HTTP %i → retryable=%s', async (status, retryable) => {
    const r = await deliverWebhook({ ...base, fetchImpl: fetchReturning(status, 'x'.repeat(2000)).f });
    expect(r).toMatchObject({ ok: false, status, retryable });
    expect(r.bodyExcerpt!.length).toBeLessThanOrEqual(500); // 応答本文は短く切って記録する
    expect(r.error).toBe(status < 400 ? 'redirect' : 'http_error');
  });
  it('ネットワーク障害・タイムアウトは再試行する', async () => {
    expect(await deliverWebhook({ ...base, fetchImpl: fetchReturning(new Error('ECONNRESET')).f })).toMatchObject({ ok: false, error: 'network', retryable: true });
    const slow = async (_u: string, init: { signal: AbortSignal }) => new Promise<never>((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    const r = await deliverWebhook({ ...base, timeoutMs: 20, fetchImpl: slow as never });
    expect(r).toMatchObject({ ok: false, error: 'timeout', retryable: true });
  });
  it('安全でない宛先には接続しない(再試行もしない)', async () => {
    for (const url of ['http://shop.example.com/', 'https://127.0.0.1/', 'https://169.254.169.254/latest/meta-data/', 'https://user:pw@shop.example.com/', 'https://localhost/x', 'https://shop.example.com:8080/']) {
      const f = fetchReturning(200);
      expect(await deliverWebhook({ ...base, url, fetchImpl: f.f }), url).toMatchObject({ ok: false, error: 'unsafe_url', retryable: false });
      expect(f.calls).toHaveLength(0);
    }
    const f = fetchReturning(200);
    expect(await deliverWebhook({ ...base, resolve: async () => ['10.0.0.5'], fetchImpl: f.f })).toMatchObject({ error: 'unsafe_url' }); // 公開名が内部へ解決される
    expect(f.calls).toHaveLength(0);
    expect((await deliverWebhook({ ...base, resolve: async () => ['93.184.216.34'], fetchImpl: f.f })).ok).toBe(true);
  });
});
