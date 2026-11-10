import { describe, expect, it, vi } from 'vitest';
import { buildGs1ProductLink, toGtin14 } from '../scripts/catalog/biz-library/gs1ProductLink';
import { checkLighthouseBudget } from '../scripts/catalog/biz-library/lighthouseBudget';
import { classifySesFeedback } from '../scripts/catalog/biz-library/sesEmailFeedback';
import { stripeRequest } from '../scripts/catalog/biz-library/stripeApi';
import { diffStripeEntitlementKeys, listStripeEntitlementKeys } from '../scripts/catalog/biz-library/stripeEntitlements';
import { parseTraceparent, startTraceSpan } from '../scripts/catalog/biz-library/traceContext';

describe('Stripe entitlement synchronization', () => {
  const key = 'fixture-key';
  const item = { id: 'ent_1', lookup_key: 'export' };

  it('全件が空になったときは旧機能キーを削除対象にする', async () => {
    const active = await listStripeEntitlementKeys('cus_demo', {
      apiKey: key, fetchImpl: async () => Response.json({ object: 'list', data: [], has_more: false }),
    });
    expect(diffStripeEntitlementKeys(['export', 'export'], active)).toEqual({ active: [], added: [], removed: ['export'] });
  });

  it('空の継続ページと再送されたページを検出する', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => Response.json({ object: 'list', data: [item], has_more: true }));
    await expect(listStripeEntitlementKeys('cus_demo', { apiKey: key, fetchImpl })).rejects.toThrow(/repeated/);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(new URL(fetchImpl.mock.calls[1][0]).searchParams.get('starting_after')).toBe('ent_1');
    await expect(listStripeEntitlementKeys('cus_demo', {
      apiKey: key, fetchImpl: async () => Response.json({ object: 'list', data: [], has_more: true }),
    })).rejects.toThrow(/cursor/);
  });

  it('途中の不正な成功応答はエラーを返し、旧一覧の部分差分を作れない', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(Response.json({ object: 'list', data: [item], has_more: true }))
      .mockResolvedValueOnce(new Response('<html>upstream error</html>', { status: 200, headers: { 'request-id': 'req_bad' } }));
    await expect(listStripeEntitlementKeys('cus_demo', { apiKey: key, fetchImpl })).rejects.toMatchObject({
      name: 'StripeError', status: 200, code: 'invalid_response', requestId: 'req_bad',
    });
    await expect(stripeRequest('GET', '/v1/customers', {}, {
      apiKey: key, fetchImpl: async () => Response.json(null, { status: 503, headers: { 'request-id': 'req_503' } }),
    })).rejects.toMatchObject({ name: 'StripeError', status: 503, requestId: 'req_503' });
    await expect(stripeRequest('DELETE', '/v1/example', {}, {
      apiKey: key, fetchImpl: async () => new Response(null, { status: 204 }),
    })).resolves.toEqual({});
  });
});

describe('GS1 Digital Link', () => {
  it('GTIN-8/12/13/14 をチェックディジット付きで 14 桁に揃える', () => {
    expect(toGtin14('96385074')).toBe('00000096385074');
    expect(toGtin14('036000291452')).toBe('00036000291452');
    expect(toGtin14('9520123456788')).toBe('09520123456788');
    expect(toGtin14('09520123456788')).toBe('09520123456788');
    expect(() => toGtin14('9520123456789')).toThrow(/check digit/);
    expect(() => toGtin14('00000000')).toThrow(/GTIN/);
  });

  it('ロットの区切り文字をエンコードし、URL が正規化する値を拒否する', () => {
    const origin = 'https://brand.example.com';
    const product = { gtin: '9520123456788', lot: 'A/B:C', serial: '%2F' };
    expect(buildGs1ProductLink(origin, product)).toBe(origin + '/01/09520123456788/10/A%2FB%3AC/21/%252F');
    expect(() => buildGs1ProductLink(origin, { ...product, lot: '..' })).toThrow(/lot or serial/);
    expect(() => buildGs1ProductLink(origin + '/prefix', product)).toThrow(/resolver origin/);
  });
});

describe('W3C traceparent propagation', () => {
  const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';
  const parentSpanId = '00f067aa0ba902b7';
  const source = `00-${traceId}-${parentSpanId}-09`;
  const random = (length: number) => new Uint8Array(length).fill(0x1a);

  it('version 00 のヘッダーを引き継ぎ、予約ビットを送信しない', () => {
    expect(parseTraceparent(source)).toEqual({ traceId, parentSpanId, sampled: true });
    expect(startTraceSpan(source, { trustIncoming: true, random })).toEqual({
      traceId, spanId: '1a'.repeat(8), parentSpanId, sampled: true, traceparent: `00-${traceId}-${'1a'.repeat(8)}-01`,
    });
  });

  it('外部や無効なヘッダーでは新しいトレースを作り、全ゼロ ID を送らない', () => {
    expect(parseTraceparent(`00-${'0'.repeat(32)}-${parentSpanId}-01`)).toBeNull();
    expect(parseTraceparent(`00-${traceId}-${'0'.repeat(16)}-01`)).toBeNull();
    expect(parseTraceparent(source + ',' + source)).toBeNull();
    expect(parseTraceparent(source.replace(/^00/, '01'))).toBeNull();
    expect(startTraceSpan(source, { trustIncoming: false, random })).toMatchObject({
      traceId: '1a'.repeat(16), parentSpanId: null, sampled: false,
    });
    expect(() => startTraceSpan(null, { trustIncoming: true, random: (size) => new Uint8Array(size) })).toThrow(/nonzero/);
  });
});

describe('SES delivery feedback', () => {
  const account = '123456789012';
  const mail = { sendingAccountId: account, messageId: 'msg', destination: ['Recipient@example.com'] };
  it('宛先集合を照合し、一致しない通知を一括抑止に使わない', () => {
    const event = {
      notificationType: 'Bounce', mail,
      bounce: { bounceType: 'Permanent', feedbackId: 'fb', bouncedRecipients: [{ emailAddress: 'recipient@example.com' }] },
    };
    expect(classifySesFeedback(event, account)).toEqual({
      kind: 'review', reason: 'ambiguous-recipients', messageId: 'msg', feedbackId: 'fb',
    });
    expect(() => classifySesFeedback(event, '999999999999')).toThrow(/account/);
  });

  it('苦情の種類に抑止の根拠がない場合は要確認にする', () => {
    expect(classifySesFeedback({
      eventType: 'Complaint', mail,
      complaint: { feedbackId: 'fb', complaintFeedbackType: 'not-spam', complainedRecipients: [{ emailAddress: 'Recipient@EXAMPLE.COM' }] },
    }, account)).toEqual({ kind: 'review', reason: 'complaint-feedback-type', messageId: 'msg', feedbackId: 'fb' });
  });
});

describe('Lighthouse performance budget', () => {
  const limits = { lcpMs: 2500, cls: 0.1, tbtMs: 200 };
  const report = (lcp: number) => ({
    lighthouseVersion: '12.8.2', finalDisplayedUrl: 'https://example.com/',
    configSettings: { formFactor: 'mobile', throttlingMethod: 'simulate' },
    audits: {
      'largest-contentful-paint': { numericUnit: 'millisecond', numericValue: lcp },
      'cumulative-layout-shift': { numericUnit: 'unitless', numericValue: 0.1 },
      'total-blocking-time': { numericUnit: 'millisecond', numericValue: 200 },
    },
  });
  it('偶数の中央値を求め、予算と同値なら通過する', () => {
    expect(checkLighthouseBudget([report(2000), report(3000)], limits)).toMatchObject({
      medians: limits, runs: 2, passes: true, violations: [],
    });
  });

  it('計測条件違い、エラー、欠損、単位違いを通過として扱わない', () => {
    const baseline = report(2400);
    expect(() => checkLighthouseBudget([baseline, { ...baseline, lighthouseVersion: '13.0.0' }], limits)).toThrow(/comparable/);
    expect(() => checkLighthouseBudget([{ ...baseline, runtimeError: { code: 'ERRORED' } }], limits)).toThrow(/failed/);
    expect(() => checkLighthouseBudget([{ ...baseline, audits: {} }], limits)).toThrow(/largest-contentful-paint/);
    const invalid = report(2400);
    invalid.audits['cumulative-layout-shift'].numericUnit = 'millisecond';
    expect(() => checkLighthouseBudget([invalid], limits)).toThrow(/unit/);
  });
});
