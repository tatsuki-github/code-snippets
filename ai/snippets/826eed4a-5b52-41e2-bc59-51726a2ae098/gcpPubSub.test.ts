import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import {
  decodeJsonMessage, JsonPublisher, PoisonMessageError, PubSubPublishError, PUBSUB_LIMITS, publisherOptions, startSubscriber,
  subscriberOptions, type ReceivedMessage, type SubscriptionLike, type TopicLike,
} from './gcpPubSub';

function fakeTopic(fail?: (m: { orderingKey?: string }) => boolean) {
  const sent: { data: Buffer; attributes?: Record<string, string>; orderingKey?: string }[] = [];
  const resumed: string[] = []; let flushed = 0, seq = 0;
  const topic: TopicLike = {
    name: 'projects/p/topics/t',
    async publishMessage(m) { if (fail?.(m)) throw new Error('DEADLINE_EXCEEDED'); sent.push(m); return `m${++seq}`; },
    resumePublishing(k) { resumed.push(k); },
    async flush() { flushed++; },
  };
  return { topic, sent, resumed, flushed: () => flushed };
}

class FakeSubscription extends EventEmitter implements SubscriptionLike {
  readonly name = 'projects/p/subscriptions/s';
  closed = 0;
  async close() { this.closed++; }
}
function message(id: string, data: string | Buffer) {
  const m = { id, data: Buffer.from(data), attributes: {}, deliveryAttempt: 0, acked: 0, nacked: 0, ack() { m.acked++; }, nack() { m.nacked++; } };
  return m satisfies ReceivedMessage;
}
const tick = () => new Promise((r) => setImmediate(r));

describe('公開', () => {
  it('JSON と属性（content-type 付き）を送り、メッセージ ID を返す', async () => {
    const f = fakeTopic(); const p = new JsonPublisher(f.topic);
    expect(await p.publish({ a: 1 }, { attributes: { eventType: 'x' } })).toBe('m1');
    expect(JSON.parse(f.sent[0]!.data.toString())).toEqual({ a: 1 });
    expect(f.sent[0]!.attributes).toEqual({ 'content-type': 'application/json', eventType: 'x' });
    expect(f.sent[0]!.orderingKey).toBeUndefined();
    await p.flush(); expect(f.flushed()).toBe(1);
  });
  it('順序指定キー付きで失敗したら resumePublishing してから PubSubPublishError', async () => {
    const f = fakeTopic((m) => m.orderingKey === 'k1'); const p = new JsonPublisher(f.topic);
    const err = await p.publish({ n: 1 }, { orderingKey: 'k1' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PubSubPublishError);
    expect((err as PubSubPublishError).orderingKey).toBe('k1');
    expect(f.resumed).toEqual(['k1']);
    await p.publish({ n: 2 }, { orderingKey: 'k2' });
    expect(f.sent[0]!.orderingKey).toBe('k2');
    const noKey = new JsonPublisher(fakeTopic(() => true).topic);
    await expect(noKey.publish({})).rejects.toBeInstanceOf(PubSubPublishError);
  });
  it('制限を超える属性・サイズ・キーは送る前に弾く', async () => {
    const f = fakeTopic(); const p = new JsonPublisher(f.topic);
    await expect(p.publish({}, { attributes: { googx: 'v' } })).rejects.toBeInstanceOf(RangeError);
    await expect(p.publish({}, { attributes: { k: 'x'.repeat(1025) } })).rejects.toBeInstanceOf(RangeError);
    await expect(p.publish({}, { attributes: Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`k${i}`, 'v'])) })).rejects.toBeInstanceOf(RangeError);
    await expect(p.publish('x'.repeat(PUBSUB_LIMITS.maxMessageBytes))).rejects.toThrow(/Cloud Storage/);
    await expect(p.publish({}, { orderingKey: '' })).rejects.toBeInstanceOf(RangeError);
    expect(f.sent).toHaveLength(0);
  });
  it('publisherOptions / subscriberOptions の既定と上書き', () => {
    expect(publisherOptions({ messageOrdering: true, batching: { maxMilliseconds: 50 } })).toEqual({ batching: { maxMessages: 100, maxBytes: 1048576, maxMilliseconds: 50 }, messageOrdering: true });
    expect(subscriberOptions({ maxMessages: 5 }).flowControl).toEqual({ maxMessages: 5, maxBytes: 52428800, allowExcessMessages: false });
  });
});

describe('受信', () => {
  it('成功で ack、例外で nack、PoisonMessageError（JSON でない等）は ack して捨てる', async () => {
    const sub = new FakeSubscription(); const errors: string[] = [];
    startSubscriber(sub, async (m) => {
      const body = decodeJsonMessage<{ ok: boolean }>(m);
      if (!body.ok) throw new Error('一時的な失敗');
    }, { onHandlerError: (e, m) => errors.push(`${m.id}:${(e as Error).name}`) });
    const ok = message('1', '{"ok":true}'), ng = message('2', '{"ok":false}'), bad = message('3', 'not json');
    sub.emit('message', ok); sub.emit('message', ng); sub.emit('message', bad);
    await tick();
    expect([ok.acked, ok.nacked, ng.acked, ng.nacked, bad.acked, bad.nacked]).toEqual([1, 0, 0, 1, 1, 0]);
    expect(errors).toEqual(['2:Error', '3:PoisonMessageError']);
  });
  it('stop は処理中を待ってから close し、停止中に届いたものは nack する', async () => {
    const sub = new FakeSubscription(); let release!: () => void;
    const r = startSubscriber(sub, () => new Promise<void>((res) => { release = res; }));
    const slow = message('1', '{}'); sub.emit('message', slow);
    const stopped = r.stop();
    const late = message('2', '{}'); sub.emit('message', late);
    await tick();
    expect(late.nacked).toBe(1);
    expect(sub.closed).toBe(0);
    release(); await stopped;
    expect(slow.acked).toBe(1); expect(sub.closed).toBe(1);
    await expect(r.done).resolves.toBeUndefined();
    await r.stop(); expect(sub.closed).toBe(1); // 2 回目は同じ Promise
  });
  it('処理が終わらなくても drainTimeoutMs で close する', async () => {
    const sub = new FakeSubscription();
    const r = startSubscriber(sub, () => new Promise<void>(() => {}), { drainTimeoutMs: 5 });
    sub.emit('message', message('1', '{}'));
    await r.stop();
    expect(sub.closed).toBe(1);
  });
  it("'error' イベントで停止し、done が reject される", async () => {
    const sub = new FakeSubscription();
    const r = startSubscriber(sub, async () => {});
    sub.emit('error', Object.assign(new Error('7 PERMISSION_DENIED'), { code: 7 }));
    await expect(r.done).rejects.toThrow(/PERMISSION_DENIED/);
    expect(sub.closed).toBe(1);
  });
  it('decodeJsonMessage は不正な JSON で PoisonMessageError', () => {
    expect(decodeJsonMessage({ id: 'a', data: Buffer.from('[1]') })).toEqual([1]);
    expect(() => decodeJsonMessage({ id: 'a', data: Buffer.from('{') })).toThrow(PoisonMessageError);
  });
});
