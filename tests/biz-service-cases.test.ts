import { createHmac, generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { readDiscordInteraction } from '../scripts/catalog/biz-library/discordInteraction';
import { collectCalendarSync } from '../scripts/catalog/biz-library/googleCalendarSync';
import { GoogleApiError } from '../scripts/catalog/biz-library/googleApi';
import { syncKintoneStringFields } from '../scripts/catalog/biz-library/kintoneRevisionSync';
import { sendLinePushWithRetry } from '../scripts/catalog/biz-library/linePushRetry';
import { planLineRichMenuSwitch } from '../scripts/catalog/biz-library/lineRichMenuAlias';
import { ingestLineWebhook } from '../scripts/catalog/biz-library/lineWebhookInbox';
import { readWorksTextMessage } from '../scripts/catalog/biz-library/lineWorksCallback';
import { readShopifyOrderCreated } from '../scripts/catalog/biz-library/shopifyOrderWebhook';
import { readSlackCommand } from '../scripts/catalog/biz-library/slackCommand';
import { decideTwilioSmsStatus, readTwilioSmsStatus } from '../scripts/catalog/biz-library/twilioSmsStatus';
import { verifyTwilioSignature } from '../scripts/catalog/biz-library/twilioSms';
import { verifyHmacSha256, verifyStripeSignature } from '../scripts/catalog/biz-library/webhookSignature';

const secret = 'fixture-signing-secret';
const now = 1_790_000_000_000;
const timestamp = String(now / 1000);
const hmac = (body: Uint8Array) => createHmac('sha256', secret).update(body).digest('base64');

describe('外部サービス連携', () => {
  it('HMAC は UTF-8 再エンコードで変わるバイト列もそのまま検証する', async () => {
    const body = Uint8Array.of(0, 255, 65);
    expect(await verifyHmacSha256(body, secret, hmac(body), 'base64')).toBe(true);
    expect(await verifyHmacSha256(new TextDecoder().decode(body), secret, hmac(body), 'base64')).toBe(false);
    const v1 = createHmac('sha256', secret).update(timestamp + '.').update(body).digest('hex');
    expect(await verifyStripeSignature(body, `t=${timestamp},v1=${v1}`, secret, 300, now)).toBe(true);
    expect(await verifyStripeSignature(body, `t=${timestamp},v1=${v1}`, secret, NaN, now)).toBe(false);
  });

  it('LINE は空 Webhook を許し、別宛先・署名改ざん・不正なイベントを保存前に拒否する', async () => {
    const putMany = vi.fn(async () => 1);
    const options = { channelSecret: secret, destination: 'target', store: { putMany } };
    const empty = Buffer.from('{"destination":"target","events":[]}');
    expect(await ingestLineWebhook(empty, hmac(empty), options)).toEqual({ accepted: 0, duplicate: 0 });
    await expect(ingestLineWebhook(empty, hmac(empty), { ...options, destination: 'other' })).rejects.toThrow(/destination/);
    const invalid = Buffer.from('{"destination":"target","events":[{"type":"message"}]}');
    await expect(ingestLineWebhook(invalid, hmac(empty), options)).rejects.toThrow(/signature/);
    await expect(ingestLineWebhook(invalid, hmac(invalid), options)).rejects.toThrow(/event/);
    expect(putMany).not.toHaveBeenCalled();
  });

  it('LINE プッシュは通信失敗を同じ要求で再試行し、期限切れや ID のない 409 を受理済みにしない', async () => {
    const job = { to: 'U1', text: '通知', firstAttemptAt: now, retryKey: '123e4567-e89b-12d3-a456-426614174000' };
    const send = vi.fn().mockRejectedValueOnce(new TypeError('network')).mockResolvedValueOnce(new Response('{}'));
    const options = { fetchImpl: send, now: () => now, sleep: async () => undefined };
    expect(await sendLinePushWithRetry(job, secret, options)).toEqual({ status: 'accepted', attempts: 2 });
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
    await expect(sendLinePushWithRetry(job, secret, { ...options, now: () => now + 86_400_000 })).rejects.toThrow(/expired/);
    await expect(sendLinePushWithRetry(job, secret, {
      ...options, fetchImpl: async () => new Response('{}', { status: 409 }),
    })).rejects.toMatchObject({ status: 409 });
    await expect(sendLinePushWithRetry({ ...job, text: 'a'.repeat(25_001) }, secret, options)).rejects.toThrow(RangeError);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('LINE メニューは不正なエイリアスや 300 コード単位を超える切替データを拒否する', () => {
    const desiredMenuId = 'richmenu-' + 'a'.repeat(32);
    expect(() => planLineRichMenuSwitch({ aliasId: '../book', desiredMenuId }, 'tab=book')).toThrow(/ID/);
    expect(() => planLineRichMenuSwitch({ aliasId: 'book', desiredMenuId }, '😀'.repeat(151))).toThrow(/data/);
  });

  it('LINE WORKS の署名と Bot ID が正しくても別ドメインを拒否する', async () => {
    const raw = Buffer.from('{"type":"message","source":{"domainId":123},"content":{"type":"text"}}');
    const headers = new Headers({ 'X-WORKS-BotId': '42', 'X-WORKS-Signature': hmac(raw) });
    await expect(readWorksTextMessage(raw, headers, { botId: '42', botSecret: secret, domainId: 456 })).rejects.toThrow(/domain/);
    await expect(readWorksTextMessage(raw, headers, { botId: '43', botSecret: secret, domainId: 123 })).rejects.toThrow(/signature/);
  });

  it('Slack は正規のフォームを読み、期限切れ・別ワークスペース・重複キーを拒否する', async () => {
    const form = 'team_id=T1&api_app_id=A1&channel_id=C1&user_id=U1&command=%2Fleave&text=';
    const options = { signingSecret: secret, teamId: 'T1', appId: 'A1', command: '/leave', now };
    const read = (body: string, config = options) => {
      const raw = Buffer.from(body);
      const signature = createHmac('sha256', secret).update(`v0:${timestamp}:`).update(raw).digest('hex');
      return readSlackCommand(raw, new Headers({
        'content-type': 'application/x-www-form-urlencoded',
        'x-slack-request-timestamp': timestamp, 'x-slack-signature': 'v0=' + signature,
      }), config);
    };
    expect(await read(form)).toMatchObject({ userId: 'U1', text: '' });
    await expect(read(form, { ...options, now: now + 301_000 })).rejects.toThrow(/timestamp/);
    await expect(read(form, { ...options, teamId: 'T2' })).rejects.toThrow(/unexpected Slack/);
    await expect(read(form + '&text=duplicate')).rejects.toThrow(/field/);
  });

  it('Discord は署名付きの最小 PING を受け入れ、1 バイトでも異なる本文を拒否する', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const publicKeyHex = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex');
    const raw = Buffer.from('{"type":1}');
    const signature = sign(null, Buffer.concat([Buffer.from(timestamp), raw]), privateKey).toString('hex');
    const headers = new Headers({ 'x-signature-ed25519': signature, 'x-signature-timestamp': timestamp });
    const options = { publicKeyHex, applicationId: '123', now };
    expect(await readDiscordInteraction(raw, headers, options)).toEqual({ kind: 'ping', response: { type: 1 } });
    await expect(readDiscordInteraction(Buffer.from('{"type":1} '), headers, options)).rejects.toThrow(/signature/);
    await expect(readDiscordInteraction(raw, headers, { ...options, now: now + 301_000 })).rejects.toThrow(/timestamp/);
  });

  it('Shopify は配送 ID とイベント ID を別に返し、別ショップや改ざんを拒否する', async () => {
    const raw = Buffer.from('{"admin_graphql_api_id":"gid://shopify/Order/9007199254740993"}');
    const headers = new Headers({
      'x-shopify-hmac-sha256': hmac(raw), 'x-shopify-topic': 'orders/create', 'x-shopify-shop-domain': 'demo.myshopify.com',
      'x-shopify-webhook-id': 'delivery-a', 'x-shopify-event-id': 'action-a',
    });
    const options = { clientSecret: secret, shop: 'demo.myshopify.com' };
    expect(await readShopifyOrderCreated(raw, headers, options))
      .toMatchObject({ deliveryId: 'delivery-a', eventId: 'action-a', orderId: 'gid://shopify/Order/9007199254740993' });
    await expect(readShopifyOrderCreated(raw, headers, { ...options, shop: 'other.myshopify.com' })).rejects.toThrow(/shop/);
    await expect(readShopifyOrderCreated(raw.subarray(1), headers, options)).rejects.toThrow(/signature/);
  });

  it('Calendar の途中失敗で不完全な結果を返さず、同じページトークンのループを止める', async () => {
    const request = vi.fn().mockResolvedValue({ items: [{ id: 'one' }], nextPageToken: 'repeated' });
    await expect(collectCalendarSync({ request }, 'primary', 'initial')).rejects.toThrow(/repeated/);
    expect(request).toHaveBeenCalledTimes(2);
    request.mockReset().mockResolvedValueOnce({ items: [{ id: 'one' }], nextPageToken: 'next' })
      .mockRejectedValueOnce(new GoogleApiError(500, 'failed'));
    await expect(collectCalendarSync({ request }, 'primary', 'initial')).rejects.toMatchObject({ status: 500 });
  });

  it('Twilio は実際の公開 URL と全フィールドを署名対象にし、配信状態を逆戻りさせない', async () => {
    const publicUrl = 'https://example.com/sms?source=fixture';
    const accountSid = 'AC' + 'a'.repeat(32);
    const form = new URLSearchParams({ AccountSid: accountSid, MessageSid: 'SM' + 'b'.repeat(32), MessageStatus: 'failed', ErrorCode: '30007' });
    const signature = createHmac('sha1', secret).update(publicUrl + [...form].sort().map(([key, value]) => key + value).join('')).digest('base64');
    const options = { publicUrl, authToken: secret, accountSid };
    expect(await readTwilioSmsStatus(form.toString(), signature, options)).toMatchObject({ status: 'failed', errorCode: '30007' });
    await expect(readTwilioSmsStatus(form.toString(), signature, { ...options, publicUrl: 'https://example.com/sms' })).rejects.toThrow(/signature/);
    await expect(readTwilioSmsStatus(form.toString() + '&MessageStatus=sent', signature, options)).rejects.toThrow(/duplicate/);
    expect(await verifyTwilioSignature(publicUrl, {}, signature, '')).toBe(false);
    expect(decideTwilioSmsStatus('delivered', 'sent')).toBe('ignore');
    expect(decideTwilioSmsStatus('sent', 'delivered')).toBe('apply');
    expect(decideTwilioSmsStatus('delivered', 'undelivered')).toBe('conflict');
  });

  it('kintone の同一値は更新せず、revision 競合時にも上書きしない', async () => {
    const record = { $revision: { value: '7' }, Stage: { value: 'New' } };
    const fetchImpl = vi.fn().mockImplementation(async (_url, request) =>
      request.method === 'GET' ? Response.json({ record }) : Response.json({ code: 'GAIA_CO02' }, { status: 409 }));
    const options = { subdomain: 'fixture', apiToken: 'fixture-token', fetchImpl };
    expect(await syncKintoneStringFields(options, 1, 2, { Stage: 'New' })).toEqual({ status: 'unchanged', revision: '7' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(await syncKintoneStringFields(options, 1, 2, { Stage: 'Won' })).toEqual({ status: 'conflict', revision: '7' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(JSON.parse(fetchImpl.mock.calls[2][1].body)).toEqual({ app: 1, id: 2, revision: '7', record: { Stage: { value: 'Won' } } });
  });
});
