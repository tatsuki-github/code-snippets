import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { selectAcceptLanguage } from '../scripts/catalog/biz-library/acceptLanguage';
import { sumAppStoreSalesUnits } from '../scripts/catalog/biz-library/appStoreSalesUnits';
import { classifyCalendlyInvitee } from '../scripts/catalog/biz-library/calendlyInviteeChange';
import { routeCloudEvent } from '../scripts/catalog/biz-library/cloudEventRoute';
import { parseCsv } from '../scripts/catalog/biz-library/csv';
import { selectDropboxChanges } from '../scripts/catalog/biz-library/dropboxWebhook';
import { buildGa4Purchase } from '../scripts/catalog/biz-library/ga4PurchaseEvent';
import { selectGitLabDeploy } from '../scripts/catalog/biz-library/gitlabPushHook';
import { planGrafanaAlertUpdates } from '../scripts/catalog/biz-library/grafanaAlertBatch';
import { collectGraphDriveDelta } from '../scripts/catalog/biz-library/graphDriveDelta';
import { planEtagRevalidation } from '../scripts/catalog/biz-library/httpEtagCache';
import { verifyHubSpotWebhookV3 } from '../scripts/catalog/biz-library/hubspotWebhookV3';
import { applyJsonMergePatch } from '../scripts/catalog/biz-library/jsonMergePatch';
import { resolveJsonPointer } from '../scripts/catalog/biz-library/jsonPointer';
import { summarizeJUnitReports } from '../scripts/catalog/biz-library/junitSummary';
import { parseMailchimpAudienceChange } from '../scripts/catalog/biz-library/mailchimpAudienceWebhook';
import { readNdjson } from '../scripts/catalog/biz-library/ndjsonStream';
import { readPaddleEvent } from '../scripts/catalog/biz-library/paddleWebhook';
import { formatPrometheusText } from '../scripts/catalog/biz-library/prometheusText';
import { readPubSubPush } from '../scripts/catalog/biz-library/pubsubPush';
import { correlateQboBatch } from '../scripts/catalog/biz-library/quickbooksBatch';
import { compareS3Sequencers, readS3ObjectChanges } from '../scripts/catalog/biz-library/s3ObjectEvent';
import { collectSearchAnalytics } from '../scripts/catalog/biz-library/searchConsoleRows';
import { buildSheetsRawAppend } from '../scripts/catalog/biz-library/sheetsRawAppend';
import { readShopifyBulkCatalog } from '../scripts/catalog/biz-library/shopifyBulkCatalog';
import { verifySquareWebhook } from '../scripts/catalog/biz-library/squareWebhook';
import { reconcileStripePayout } from '../scripts/catalog/biz-library/stripePayoutBalance';
import { verifySvixWebhook } from '../scripts/catalog/biz-library/svixWebhook';
import { readTelegramText } from '../scripts/catalog/biz-library/telegramTextWebhook';
import { verifyHmacSha256 } from '../scripts/catalog/biz-library/webhookSignature';
import { readWooOrderNotification } from '../scripts/catalog/biz-library/wooOrderWebhook';
import { readZoomWebhook } from '../scripts/catalog/biz-library/zoomWebhook';

const secret = 'fixture-key';
const timestamp = '1790000000';
const now = Number(timestamp) * 1000;
const bytes = (input: string) => new TextEncoder().encode(input);
const mac = (input: string | Uint8Array, encoding: 'base64' | 'hex' = 'hex') =>
  createHmac('sha256', secret).update(input).digest(encoding);
async function consume(iterable: AsyncIterable<unknown>) {
  const result: unknown[] = [];
  for await (const value of iterable) result.push(value);
  return result;
}

describe('Webhook の受信境界', () => {
  it('HMAC はバイナリ鍵とUTF-8へ変換できない生バイトを変更せず検証する', async () => {
    const key = Uint8Array.of(0, 254, 255);
    const body = Uint8Array.of(0, 128, 255);
    const signature = createHmac('sha256', key).update('v1.').update(body).update('.end').digest('base64');
    await expect(verifyHmacSha256(body, key, signature, 'base64', { prefix: 'v1.', suffix: '.end' })).resolves.toBe(true);
    await expect(verifyHmacSha256(body, key, signature, 'base64', { prefix: 'v2.', suffix: '.end' })).resolves.toBe(false);
    await expect(verifyHmacSha256(body, key, signature.replace(/=$/, ''), 'base64')).resolves.toBe(false);
  });

  it('HubSpot の時刻やURLの非対象文字を変えると署名が一致しない', async () => {
    const publicUri = 'https://hooks.example/notify?token=%2F%26';
    const rawBody = bytes('{"name":"熊本"}');
    const ts = String(now);
    const signature = createHmac('sha256', secret)
      .update('POSThttps://hooks.example/notify?token=/%26').update(rawBody).update(ts).digest('base64');
    const request = { method: 'POST', publicUri, rawBody, timestamp: ts, signature };
    await expect(verifyHubSpotWebhookV3(request, secret, now)).resolves.toBe(true);
    await expect(verifyHubSpotWebhookV3(request, secret, now - 300_001)).resolves.toBe(false);
    await expect(verifyHubSpotWebhookV3({ ...request, publicUri: publicUri.replace('%26', '&') }, secret, now)).resolves.toBe(false);
  });

  it('Zoom は認証の前に壊れたJSONを解析しない', async () => {
    const invalidJson = '{';
    await expect(readZoomWebhook(invalidJson, null, null, secret, now)).resolves.toEqual({ kind: 'unauthorized' });
    await expect(readZoomWebhook(invalidJson, 'v0=wrong', timestamp, secret, now)).resolves.toEqual({ kind: 'unauthorized' });
    const body = '{"event":"meeting.ended","payload":{}}';
    const signature = 'v0=' + mac('v0:' + timestamp + ':' + body);
    await expect(readZoomWebhook(body, signature, timestamp, secret, now)).resolves.toMatchObject({ kind: 'event' });
  });

  it('GitLab は有効なトークンでも対象外プロジェクトのPushを無視する', () => {
    const event = { object_kind: 'push', ref: 'refs/heads/main', project_id: 2, after: 'f'.repeat(40) };
    expect(selectGitLabDeploy(event, { token: secret, event: 'Push Hook' }, {
      token: secret, projectId: 1, branch: 'main',
    })).toEqual({ kind: 'ignored' });
  });

  it('WooCommerce は署名が正しくても不正な注文IDを拒否する', async () => {
    const body = '{"id":-1}';
    const signature = mac(body, 'base64');
    await expect(readWooOrderNotification(body, signature, 'order.created', secret)).rejects.toThrow('order ID');
    await expect(readWooOrderNotification(body, signature, 'product.updated', secret)).resolves.toEqual({ kind: 'ignored' });
  });

  it('Telegram は不正なupdate_idを拒否して処理キーにしない', () => {
    expect(() => readTelegramText({ update_id: -1 }, secret, secret)).toThrow('update_id');
    expect(readTelegramText({ update_id: 1 }, 'x'.repeat(secret.length), secret)).toEqual({ kind: 'unauthorized' });
  });

  it('Paddle は古い署名を受け付けず、指定時刻ちょうどの通知を受け付ける', async () => {
    const body = '{"event_id":"evt_1","event_type":"transaction.completed"}';
    const header = 'ts=' + timestamp + ';h1=' + mac(timestamp + ':' + body);
    await expect(readPaddleEvent(body, header, secret, now + 5000)).resolves.toMatchObject({ eventId: 'evt_1' });
    await expect(readPaddleEvent(body, header, secret, now + 5001)).resolves.toBeNull();
  });

  it('Svix は不正なバイナリ鍵と複数フィールドに見える配送IDを拒否する', async () => {
    await expect(verifySvixWebhook('{}', { id: 'msg_1', timestamp, signature: 'v1,abc' }, 'whsec_!', now)).resolves.toBe(false);
    await expect(verifySvixWebhook('{}', { id: 'msg_1.extra', timestamp, signature: 'v1,abc' }, 'whsec_Zml4dHVyZQ==', now)).resolves.toBe(false);
  });

  it('Square の通知先設定は平文・認証情報付きURLを拒否する', () => {
    expect(() => verifySquareWebhook('{}', 'signature', secret, 'http://hooks.example')).toThrow('URL');
    expect(() => verifySquareWebhook('{}', 'signature', secret, 'https://a:b@hooks.example')).toThrow('URL');
  });

  it('Dropbox は署名済みでも不正なアカウント配列を拒否する', async () => {
    const body = '{"list_folder":{"accounts":["dbid:ok",{"id":"bad"}]}}';
    await expect(selectDropboxChanges(body, mac(body), secret, new Set(['dbid:ok']))).rejects.toThrow('accounts');
  });

  it('Mailchimp はリストのパラメーターが二重なら失敗する', () => {
    const body = 'type=unsubscribe&data%5Blist_id%5D=one&data%5Blist_id%5D=two';
    expect(() => parseMailchimpAudienceChange(body, 'one')).toThrow('Duplicate');
  });
});

describe('データ同期と監視', () => {
  it('NDJSON は不正UTF-8、空行、BOM、バイト上限超過を拒否する', async () => {
    await expect(consume(readNdjson([Uint8Array.of(0xff)]))).rejects.toThrow('line 1');
    await expect(consume(readNdjson([bytes('{}\n\n')]))).rejects.toThrow('line 2');
    await expect(consume(readNdjson([bytes('\ufeff{}')]))).rejects.toThrow('line 1');
    await expect(consume(readNdjson([bytes('"熊"')], 4))).rejects.toThrow('byte limit');
    const large = JSON.stringify('文'.repeat(3000));
    await expect(consume(readNdjson([bytes(large)]))).resolves.toEqual(['文'.repeat(3000)]);
  });

  it('Shopify は別商品の子や過剰なバリエーションを取り込まない', async () => {
    const product = bytes('{"id":"gid://shopify/Product/1","title":"Item"}\n');
    const variant = bytes('{"id":"gid://shopify/ProductVariant/1","__parentId":"gid://shopify/Product/2","sku":null}\n');
    await expect(consume(readShopifyBulkCatalog([product, variant]))).rejects.toThrow('parent');
    const other = bytes('{"id":"gid://shopify/ProductVariant/2","__parentId":"gid://shopify/Product/1","sku":null}\n');
    await expect(consume(readShopifyBulkCatalog([product, other, other], 1))).rejects.toThrow('variant');
  });

  it('Graph は別オリジンへ認証付き取得をせず、同じカーソルの循環も止める', async () => {
    const initial = 'https://graph.microsoft.com/v1.0/me/drive/root/delta';
    const external = vi.fn(async () => ({ value: [], '@odata.nextLink': 'https://other.example/delta' }));
    await expect(collectGraphDriveDelta(initial, external)).rejects.toThrow('origin');
    expect(external).toHaveBeenCalledExactlyOnceWith(initial);
    await expect(collectGraphDriveDelta(initial, async () => ({ value: [], '@odata.nextLink': initial }))).rejects.toThrow('cycle');
    await expect(collectGraphDriveDelta('blob:' + initial, external)).rejects.toThrow('origin');
  });

  it('Search Console はページ上限で結果を打ち切って成功扱いにしない', async () => {
    const get = vi.fn(async () => ({ rows: [{ clicks: 2, impressions: 10, ctr: 0.2, position: 3 }] }));
    await expect(collectSearchAnalytics(get, { rowLimit: 1, maxPages: 2 })).rejects.toThrow('before a final page');
    expect(get.mock.calls).toEqual([[{ startRow: 0, rowLimit: 1 }], [{ startRow: 1, rowLimit: 1 }]]);
  });

  it('AppleのTSVは引用符を文字として保存し、列の不足は拒否する', () => {
    expect(sumAppStoreSalesUnits('SKU\tUnits\tCountry Code\n"literal"\t-2\tJP')).toEqual([
      { sku: '"literal"', country: 'JP', units: -2 },
    ]);
    expect(() => sumAppStoreSalesUnits('SKU\tUnits\tCountry Code\napp\t5')).toThrow('row');
  });

  it('CSVは従来の読み方を保持し、strictで閉じ引用符の後の異常を検出する', () => {
    expect(parseCsv('"ok"x,3')).toEqual([['okx', '3']]);
    expect(() => parseCsv('"ok"x,3', { quotes: 'strict' })).toThrow('quoted field');
    expect(parseCsv('"a""b",""\n', { quotes: 'strict' })).toEqual([['a"b', '']]);
  });

  it('GA4は整数オーバーフローを拒否し、同意がなければ生成を省略する', () => {
    const order = {
      analyticsAllowed: true, clientId: 'id.1', transactionId: 'T1', currency: 'JPY', fractionDigits: 0,
      items: [{ id: 'A', quantity: 2, unitMinor: Number.MAX_SAFE_INTEGER }],
    };
    expect(() => buildGa4Purchase(order)).toThrow('safe integer');
    expect(buildGa4Purchase({ ...order, analyticsAllowed: false })).toBeNull();
  });

  it('S3は異なる桁数と先行ゼロを比較し、不正なキーを拒否する', () => {
    expect(compareS3Sequencers('0FF', 'ff')).toBe(0);
    expect(compareS3Sequencers('ff', '100')).toBe(-1);
    expect(() => readS3ObjectChanges({ Records: [{
      eventVersion: '2.1', eventSource: 'aws:s3', eventName: 'ObjectCreated:Put',
      s3: { bucket: { name: 'allowed' }, object: { key: 'bad%GG', sequencer: 'ff' } },
    }] }, 'allowed')).toThrow(URIError);
  });

  it('Pub/Subは不正なBase64と最大サイズ超過を検出する', () => {
    const push = { subscription: 'projects/p/subscriptions/s', message: { messageId: '1', data: 'Zh==' } };
    expect(() => readPubSubPush(push, push.subscription)).toThrow('data');
    expect(() => readPubSubPush({ ...push, message: { messageId: '1', data: 'Zmk=' } }, push.subscription, 1)).toThrow('size');
  });

  it('CloudEvents はdataとdata_base64を同時に受け付けない', () => {
    const event = { specversion: '1.0', id: 'id', source: '/fixture', type: 'created', data_base64: 'YQ==' };
    const allowed = new Map([['/fixture', new Set(['created'])]]);
    expect(routeCloudEvent(event, allowed)).toMatchObject({ dataBase64: 'YQ==' });
    expect(() => routeCloudEvent({ ...event, data: null }, allowed)).toThrow('mutually exclusive');
  });

  it('Prometheusはラベル順の違いを重複回避に利用させず、改行をデータとして出力する', () => {
    const sample = { value: 1, labels: { a: '1', b: '2' } };
    expect(() => formatPrometheusText([{ name: 'm', type: 'gauge', samples: [
      sample, { value: 2, labels: { b: '2', a: '1' } },
    ] }])).toThrow('Duplicate');
    expect(formatPrometheusText([{ name: 'm', type: 'gauge', help: 'a\nb', samples: [sample] }])).toContain('# HELP m a\\nb\n');
  });

  it('Grafanaは解消時刻が発報より前なら拒否する', () => {
    expect(() => planGrafanaAlertUpdates({ orgId: 1, truncatedAlerts: 0, alerts: [{
      fingerprint: 'abc', status: 'resolved', startsAt: '2026-10-01T10:00:00Z', endsAt: '2026-10-01T09:59:59Z',
    }] })).toThrow('alert');
  });
});

describe('HTTP と業務データ', () => {
  it('JSON Merge Patch はプロトタイプを変更せず、ルート配列を置換する', () => {
    const patch = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
    const result = applyJsonMergePatch({}, patch);
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
    expect(Object.hasOwn(result as object, '__proto__')).toBe(true);
    expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false);
    expect(applyJsonMergePatch({ count: 1 }, [null, 2])).toEqual([null, 2]);
  });

  it('JSON Pointerはエスケープを1回だけ展開し、配列の継承をたどらない', () => {
    expect(resolveJsonPointer({ '~1': true }, '/~01')).toEqual({ found: true, value: true });
    expect(resolveJsonPointer([1], '/length')).toEqual({ found: false });
    expect(() => resolveJsonPointer({}, '/~2')).toThrow('Pointer');
  });

  it('JUnitはDTDを拒否し、結果が空ならCIを成功と判定しない', () => {
    expect(() => summarizeJUnitReports(['<!DOCTYPE testsuite><testsuite/>'])).toThrow();
    expect(summarizeJUnitReports(['<testsuite tests="1"/>'])).toMatchObject({ total: 0, ok: false });
  });

  it('Accept-Languageは具体的な拒否を親言語やワイルドカードより優先する', () => {
    expect(selectAcceptLanguage('en-US;q=0, en;q=1, *;q=0.2', ['en-US', 'en-GB'])).toBe('en-GB');
    expect(selectAcceptLanguage('en;q=1.1, *;q=0', ['en'])).toBeNull();
  });

  it('Calendlyは別ホストの招待者URIと自分を指す再予約を拒否する', () => {
    const uri = 'https://api.calendly.com/scheduled_events/ev/invitees/a';
    expect(() => classifyCalendlyInvitee({ event: 'invitee.canceled', payload: { uri, new_invitee: uri } })).toThrow('itself');
    expect(() => classifyCalendlyInvitee({ event: 'invitee.created', payload: { uri: uri.replace('.com', '.com.attacker.example') } })).toThrow('URI');
  });

  it('QuickBooks は予期しない応答キーや同じbIdの二重応答を成功扱いしない', () => {
    const requests = [{ id: 'b1', responseKey: 'Invoice' }];
    const item = { bId: 'b1', Customer: { Id: '123' } };
    expect(correlateQboBatch(requests, { BatchItemResponse: [item] })).toEqual([{ id: 'b1', status: 'unknown' }]);
    expect(() => correlateQboBatch(requests, { BatchItemResponse: [item, item] })).toThrow('duplicate');
  });

  it('ETag再検証はHEADに本文を付けず、無効なリストを304にしない', () => {
    expect(planEtagRevalidation('HEAD', '"a,b"', ',"x", W/"a,b",')).toMatchObject({ status: 304, sendBody: false });
    expect(planEtagRevalidation('HEAD', '"a,b"', '"a,b", *')).toMatchObject({ status: 200, sendBody: false });
  });

  it('SheetsのRAW追記は空行・列数不一致・NaNを拒否する', () => {
    expect(() => buildSheetsRawAppend('abc', 'Import', [])).toThrow('rows');
    expect(() => buildSheetsRawAppend('abc', 'Import', [[1], [1, 2]])).toThrow('rows');
    expect(() => buildSheetsRawAppend('abc', 'Import', [[NaN]])).toThrow('rows');
  });

  it('Stripe入金照合は重複とnet不整合を拒否し、加算時の丸めを避ける', () => {
    const row = { id: '1', currency: 'jpy', type: 'charge', amount: Number.MAX_SAFE_INTEGER, fee: 0, net: Number.MAX_SAFE_INTEGER };
    const payout = { amount: 1, currency: 'jpy' };
    expect(() => reconcileStripePayout(payout, [row, row])).toThrow('duplicate');
    expect(() => reconcileStripePayout(payout, [{ ...row, net: 1 }])).toThrow('transaction');
    expect(reconcileStripePayout(payout, [row, { ...row, id: '2' }]).netMinor).toBe('18014398509481982');
  });
});
