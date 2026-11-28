import type { APIGatewayProxyEventV2, Context, S3Event, SQSEvent, SQSRecord, ScheduledEvent } from 'aws-lambda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError, decodeS3Key, httpHandler, json, parseJsonBody, s3Handler, s3ObjectsFromEvent, scheduledHandler, sqsHandler } from './awsLambdaHandlers';

const ctx = { awsRequestId: 'req-123', getRemainingTimeInMillis: () => 12_345 } as unknown as Context;
const httpEvent = (o: Partial<APIGatewayProxyEventV2> = {}): APIGatewayProxyEventV2 => ({
  version: '2.0', routeKey: 'POST /items', rawPath: '/items', rawQueryString: '', isBase64Encoded: false,
  headers: { 'content-type': 'application/json' }, requestContext: {} as APIGatewayProxyEventV2['requestContext'], ...o,
});
const validateItem = (v: unknown) => {
  const o = v as { name?: unknown };
  if (typeof o?.name !== 'string' || !o.name) throw new Error('name は必須です');
  return { name: o.name };
};

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'info').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('HTTP API（v2）', () => {
  const h = httpHandler(async (event) => ({ status: 201, body: parseJsonBody(event, validateItem) }), { allowOrigin: 'https://app.example.com' });
  it('検証済みの JSON を返し、CORS ヘッダーを付ける', async () => {
    const r = await h(httpEvent({ body: '{"name":"a"}' }), ctx);
    expect(r).toMatchObject({ statusCode: 201, body: '{"name":"a"}' });
    expect(r.headers).toMatchObject({ 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': 'https://app.example.com' });
  });
  it('base64 の本文も読む', async () => {
    const r = await h(httpEvent({ body: Buffer.from('{"name":"日本"}').toString('base64'), isBase64Encoded: true }), ctx);
    expect(JSON.parse(r.body!)).toEqual({ name: '日本' });
  });
  it('415・400（壊れた JSON・検証失敗）・413 を JSON のエラーで返す', async () => {
    const err = async (e: APIGatewayProxyEventV2) => { const r = await h(e, ctx); return { s: r.statusCode, b: JSON.parse(r.body!) }; };
    expect(await err(httpEvent({ headers: { 'content-type': 'text/plain' }, body: 'x' }))).toMatchObject({ s: 415, b: { error: { code: 'unsupported_media_type' } } });
    expect(await err(httpEvent({ body: '{' }))).toMatchObject({ s: 400, b: { error: { code: 'invalid_json' } } });
    expect(await err(httpEvent({ body: '{}' }))).toMatchObject({ s: 400, b: { error: { code: 'validation_failed', details: 'name は必須です' } } });
    const big = httpHandler(async (e) => ({ body: parseJsonBody(e, (v) => v, 10) }));
    expect((await big(httpEvent({ body: '{"name":"0123456789"}' }), ctx)).statusCode).toBe(413);
  });
  it('想定外の例外は中身を出さず 500 と requestId を返す', async () => {
    const boom = httpHandler(async () => { throw new Error('password=secret の DB 接続に失敗'); });
    const r = await boom(httpEvent(), ctx);
    expect(r.statusCode).toBe(500);
    expect(r.body).not.toContain('secret');
    expect(JSON.parse(r.body!).error.requestId).toBe('req-123');
    expect(console.error).toHaveBeenCalled();
  });
  it('HttpError の status / code をそのまま使い、完成した応答はそのまま返す', async () => {
    const nf = httpHandler(async () => { throw new HttpError(404, 'not_found', '見つかりません'); });
    expect((await nf(httpEvent(), ctx)).statusCode).toBe(404);
    const raw = httpHandler(async () => ({ statusCode: 302, headers: { location: '/x' } }));
    expect(await raw(httpEvent(), ctx)).toEqual({ statusCode: 302, headers: { location: '/x' } });
    expect(json(204, null).body).toBe('');
  });
});

const s3Event = (keys: string[]): S3Event => ({
  Records: keys.map((key) => ({ eventName: 'ObjectCreated:Put', s3: { bucket: { name: 'bkt' }, object: { key, size: 10, sequencer: '0A' } } })) as unknown as S3Event['Records'],
});

describe('S3 イベント', () => {
  it('キーを URL デコードする（+ は空白、%2B は +）', () => {
    expect(decodeS3Key('uploads/%E6%97%A5%E6%9C%AC+file%2B1.txt')).toBe('uploads/日本 file+1.txt');
    expect(s3ObjectsFromEvent(s3Event(['a+b.txt']))[0]).toMatchObject({ bucket: 'bkt', key: 'a b.txt', size: 10, eventName: 'ObjectCreated:Put' });
    expect(s3ObjectsFromEvent({} as S3Event)).toEqual([]);
  });
  it('全件を試し、失敗があれば最後に投げる', async () => {
    const seen: string[] = [];
    const h = s3Handler(async (o) => { seen.push(o.key); if (o.key === 'bad') throw new Error('x'); });
    await expect(h(s3Event(['a', 'bad', 'c']), ctx)).rejects.toThrow(/1 件/);
    expect(seen).toEqual(['a', 'bad', 'c']);
  });
});

describe('EventBridge のスケジュール', () => {
  it('予定時刻・ルール・残り時間を渡す', async () => {
    const fn = vi.fn(async () => {});
    const event = { time: '2026-11-28T00:00:00Z', resources: ['arn:aws:events:ap-northeast-1:123456789012:rule/nightly'], 'detail-type': 'Scheduled Event' } as ScheduledEvent;
    await scheduledHandler(fn)(event, ctx);
    const info = (fn.mock.calls[0] as unknown as [{ scheduledAt: Date; rule: string; remainingMs: () => number }])[0];
    expect(info.scheduledAt.toISOString()).toBe('2026-11-28T00:00:00.000Z');
    expect(info.rule).toMatch(/rule\/nightly$/);
    expect(info.remainingMs()).toBe(12_345);
  });
});

const sqsEvent = (bodies: string[]): SQSEvent => ({
  Records: bodies.map((body, i) => ({ messageId: `m${i}`, body, attributes: { ApproximateReceiveCount: '1' } }) as unknown as SQSRecord),
});

describe('SQS（batchItemFailures）', () => {
  it('解釈・処理に失敗したレコードだけを返す', async () => {
    const h = sqsHandler<{ n: number }>(async (b) => { if (b.n === 2) throw new Error('x'); });
    expect(await h(sqsEvent(['{"n":1}', '{"n":2}', 'not json', '{"n":4}']), ctx)).toEqual({ batchItemFailures: [{ itemIdentifier: 'm1' }, { itemIdentifier: 'm2' }] });
  });
  it('FIFO は最初の失敗以降を処理せず全部返す', async () => {
    const seen: number[] = [];
    const h = sqsHandler<{ n: number }>(async (b) => { seen.push(b.n); if (b.n === 2) throw new Error('x'); }, { fifo: true });
    expect(await h(sqsEvent(['{"n":1}', '{"n":2}', '{"n":3}']), ctx)).toEqual({ batchItemFailures: [{ itemIdentifier: 'm1' }, { itemIdentifier: 'm2' }] });
    expect(seen).toEqual([1, 2]);
  });
});
