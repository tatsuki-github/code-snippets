import type { CloudEvent, Request, Response } from '@google-cloud/functions-framework';
import { getFunction } from '@google-cloud/functions-framework/testing';
import { describe, expect, it } from 'vitest';
import {
  decodePubSubEvent, HttpError, InvalidEventError, jsonHttpHandler, parseStorageObjectEvent, PUBSUB_PUBLISHED, pubSubEventHandler,
  registerFunctions, STORAGE_FINALIZED, storageFinalizedHandler, type PubSubEventData, type StorageObjectData,
} from './gcpCloudFunctionsHandlers';

/** Express の Request / Response のうち、ハンドラーが使う部分だけの偽物。 */
function call(handler: (req: Request, res: Response) => Promise<void>, r: { method?: string; contentType?: string; body?: unknown; query?: Record<string, string> }) {
  const out = { status: 0, body: undefined as unknown, headers: {} as Record<string, string> };
  const headers: Record<string, string> = r.contentType ? { 'content-type': r.contentType } : {};
  const req = { method: r.method ?? 'POST', body: r.body, query: r.query ?? {}, executionId: 'exec-1', get: (n: string) => headers[n.toLowerCase()] };
  const res = {
    status(s: number) { out.status = s; return res; },
    set(k: string, v: string) { out.headers[k] = v; return res; },
    json(b: unknown) { out.body = b; return res; },
    send(b: unknown) { out.body = b; return res; },
  };
  return handler(req as unknown as Request, res as unknown as Response).then(() => out);
}

type CreateUser = { email: string };
const parseCreateUser = (b: unknown): CreateUser => {
  const email = (b as { email?: unknown } | undefined)?.email;
  if (typeof email !== 'string' || !email.includes('@')) throw new Error('email が不正です');
  return { email };
};

describe('HTTP 関数', () => {
  const logged: unknown[] = [];
  const h = jsonHttpHandler<CreateUser, { id: string }>({
    parse: parseCreateUser,
    handle: async ({ email }) => {
      if (email === 'dup@example.com') throw new HttpError(409, 'already_exists', '登録済みです');
      if (email === 'boom@example.com') throw new Error('DB の接続文字列 secret=xyz');
      return { id: `u-${email.split('@')[0]}` };
    },
    successStatus: 201,
    logError: (e) => logged.push(e),
  });
  it('正しい JSON は 201 と結果', async () => {
    expect(await call(h, { contentType: 'application/json; charset=utf-8', body: { email: 'a@example.com' } })).toMatchObject({ status: 201, body: { id: 'u-a' } });
  });
  it('405（Allow 付き）・415・400・HttpError の status・想定外は 500 で中身を隠す', async () => {
    expect(await call(h, { method: 'PUT', contentType: 'application/json', body: {} })).toMatchObject({ status: 405, headers: { Allow: 'POST' } });
    expect(await call(h, { contentType: 'text/plain', body: 'x' })).toMatchObject({ status: 415, body: { error: { code: 'unsupported_media_type' } } });
    expect(await call(h, { contentType: 'application/json', body: { email: 'x' } })).toMatchObject({ status: 400, body: { error: { code: 'invalid_argument', message: 'email が不正です' } } });
    expect(await call(h, { contentType: 'application/json', body: undefined })).toMatchObject({ status: 400 });
    expect(await call(h, { contentType: 'application/json', body: { email: 'dup@example.com' } })).toMatchObject({ status: 409, body: { error: { code: 'already_exists' } } });
    const r = await call(h, { contentType: 'application/json', body: { email: 'boom@example.com' } });
    expect(r).toMatchObject({ status: 500, body: { error: { code: 'internal', message: '内部エラーが発生しました' } } });
    expect(JSON.stringify(r.body)).not.toContain('secret');
    expect(logged).toHaveLength(1);
    expect(await call(h, { method: 'OPTIONS' })).toMatchObject({ status: 204 });
  });
  it('GET はクエリを parse に渡す（Content-Type は見ない）', async () => {
    const g = jsonHttpHandler({ methods: ['GET'], parse: (q) => q as { id: string }, handle: async (q) => ({ echo: q.id }) });
    expect(await call(g, { method: 'GET', query: { id: '7' } })).toMatchObject({ status: 200, body: { echo: '7' } });
  });
});

const NOW = Date.parse('2026-11-28T00:00:00Z');
const pubsubEvent = (data: PubSubEventData, over: Partial<CloudEvent<PubSubEventData>> = {}): CloudEvent<PubSubEventData> => ({
  id: 'ev-1', source: '//pubsub.googleapis.com/projects/p/topics/t', specversion: '1.0', type: PUBSUB_PUBLISHED, time: '2026-11-27T23:59:00Z', data, ...over,
});
const b64 = (s: string) => Buffer.from(s).toString('base64');

describe('Pub/Sub の CloudEvent', () => {
  it('base64 をデコードし、属性・orderingKey・subscription を取り出す', () => {
    const m = decodePubSubEvent(pubsubEvent({ message: { data: b64('{"a":"日本"}'), attributes: { k: 'v' }, messageId: 'm1', orderingKey: 'o' }, subscription: 'projects/p/subscriptions/s' }));
    expect(JSON.parse(m.data.toString('utf8'))).toEqual({ a: '日本' });
    expect(m).toMatchObject({ messageId: 'm1', attributes: { k: 'v' }, orderingKey: 'o', subscription: 'projects/p/subscriptions/s' });
    expect(decodePubSubEvent(pubsubEvent({ message: { messageId: 'm2' } })).data.length).toBe(0);
    expect(() => decodePubSubEvent(pubsubEvent({ message: { messageId: 'm3', data: '***' } }))).toThrow(InvalidEventError);
    expect(() => decodePubSubEvent(pubsubEvent({}))).toThrow(InvalidEventError);
    expect(() => decodePubSubEvent(pubsubEvent({ message: { messageId: 'x' } }, { type: 'other' }))).toThrow(/想定外/);
  });
  it('不正なイベント・古いイベント・重複は handle を呼ばずに正常終了、handle の例外はそのまま投げる（再試行）', async () => {
    const seen = new Set<string>(); const handled: string[] = []; const logs: string[] = [];
    const h = pubSubEventHandler(async (m) => { if (m.messageId === 'fail') throw new Error('一時的'); handled.push(m.messageId); }, {
      now: () => NOW, log: (s) => logs.push(s), firstSeen: async (id) => { if (seen.has(id)) return false; seen.add(id); return true; },
    });
    await h(pubsubEvent({ message: { messageId: 'm1', data: b64('x') } }));
    await h(pubsubEvent({ message: { messageId: 'm1', data: b64('x') } })); // 同じイベント ID
    await h(pubsubEvent({ message: { messageId: 'old' } }, { id: 'ev-2', time: '2026-11-27T00:00:00Z' }));
    await h(pubsubEvent({ message: { messageId: 'bad', data: '%%' } }, { id: 'ev-3' }));
    await expect(h(pubsubEvent({ message: { messageId: 'fail' } }, { id: 'ev-4' }))).rejects.toThrow('一時的');
    expect(handled).toEqual(['m1']);
    expect(logs.join('\n')).toMatch(/処理済み[\s\S]*古い[\s\S]*base64/);
  });
});

const gcsEvent = (data: StorageObjectData): CloudEvent<StorageObjectData> => ({
  id: 'g-1', source: '//storage.googleapis.com/projects/_/buckets/b', specversion: '1.0', type: STORAGE_FINALIZED, subject: `objects/${data.name}`, time: '2026-11-27T23:59:30Z', data,
});

describe('Cloud Storage の finalized イベント', () => {
  it('size を数値にし、prefix 外・フォルダーの目印・大きすぎるもの・不正なものは処理しない', async () => {
    expect(parseStorageObjectEvent(gcsEvent({ bucket: 'b', name: 'in/a.csv', size: '120', generation: '17', contentType: 'text/csv' }))).toEqual({ bucket: 'b', name: 'in/a.csv', size: 120, generation: '17', contentType: 'text/csv', timeCreated: undefined });
    const got: string[] = []; const logs: string[] = [];
    const h = storageFinalizedHandler(async (o) => { got.push(o.name); }, { prefix: 'in/', maxSizeBytes: 1000, now: () => NOW, log: (s) => logs.push(s) });
    await h(gcsEvent({ bucket: 'b', name: 'in/a.csv', size: '10', generation: '1' }));
    await h(gcsEvent({ bucket: 'b', name: 'out/a.csv', size: '10', generation: '1' }));
    await h(gcsEvent({ bucket: 'b', name: 'in/folder/', size: '0', generation: '1' }));
    await h(gcsEvent({ bucket: 'b', name: 'in/big.csv', size: '5000', generation: '1' }));
    await h(gcsEvent({ bucket: 'b', name: 'in/x.csv' }));
    expect(got).toEqual(['in/a.csv']);
    expect(logs).toHaveLength(2);
    expect(() => parseStorageObjectEvent({ ...gcsEvent({ bucket: 'b', name: 'n', generation: '1' }), type: 'google.cloud.storage.object.v1.deleted' })).toThrow(InvalidEventError);
  });
});

describe('登録', () => {
  it('functions.http / functions.cloudEvent に名前で登録される', async () => {
    const handled: string[] = [];
    registerFunctions({
      http: { createUser: jsonHttpHandler({ parse: parseCreateUser, handle: async (u) => u }) },
      cloudEvent: { onOrder: pubSubEventHandler(async (m) => { handled.push(m.messageId); }, { now: () => NOW }) },
    });
    expect(typeof getFunction('createUser')).toBe('function');
    const onOrder = getFunction('onOrder') as (e: CloudEvent<PubSubEventData>) => Promise<void>;
    await onOrder(pubsubEvent({ message: { messageId: 'z' } }));
    expect(handled).toEqual(['z']);
  });
});
