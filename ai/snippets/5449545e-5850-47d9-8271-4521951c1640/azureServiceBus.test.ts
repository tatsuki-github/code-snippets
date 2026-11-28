import type { ServiceBusReceivedMessage } from '@azure/service-bus';
import { describe, expect, it } from 'vitest';
import { PermanentMessageError, createServiceBusClient, sendInBatches, shutdownServiceBus, startProcessor, type ReceiverLike, type SenderLike } from './azureServiceBus';

/** サイズを JSON の長さで近似する偽の sender。 */
function fakeSender(maxSizeInBytes = 100) {
  const sentBatches: { messageId: unknown; sessionId?: string; body: unknown }[][] = [];
  const sender = {
    createMessageBatch: async (o?: { maxSizeInBytes?: number }) => {
      const max = o?.maxSizeInBytes ?? maxSizeInBytes;
      const items: { messageId: unknown; sessionId?: string; body: unknown }[] = [];
      let size = 0;
      return {
        maxSizeInBytes: max,
        get count() { return items.length; },
        tryAddMessage: (m: { messageId: unknown; sessionId?: string; body: unknown }) => {
          const s = JSON.stringify(m.body).length;
          if (size + s > max) return false;
          size += s; items.push(m); return true;
        },
        _items: items,
      };
    },
    sendMessages: async (batch: { _items: { messageId: unknown; sessionId?: string; body: unknown }[] }) => { sentBatches.push([...batch._items]); },
  };
  return { sender: sender as unknown as SenderLike, sentBatches };
}

describe('sendInBatches', () => {
  it('上限ごとに分割し、messageId を付ける', async () => {
    const { sender, sentBatches } = fakeSender(30);
    const r = await sendInBatches(sender, [1, 2, 3, 4, 5].map((i) => ({ body: { n: `item-${i}` }, messageId: `order-${i}` })));
    expect(r).toEqual({ sent: 5, batches: 3 }); // 1 件 ≈ 14 バイト → 2 件ずつ
    expect(sentBatches.map((b) => b.map((m) => m.messageId))).toEqual([['order-1', 'order-2'], ['order-3', 'order-4'], ['order-5']]);
  });

  it('sessionId ごとに別のバッチにし、messageId がなければ UUID を付ける', async () => {
    const { sender, sentBatches } = fakeSender(1000);
    await sendInBatches(sender, [{ body: 1, sessionId: 'a' }, { body: 2, sessionId: 'b' }, { body: 3, sessionId: 'a' }]);
    expect(sentBatches.map((b) => b.map((m) => m.sessionId))).toEqual([['a', 'a'], ['b']]);
    expect(String(sentBatches[0]![0]!.messageId)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('1 件でも入らないメッセージは例外', async () => {
    const { sender } = fakeSender(10);
    await expect(sendInBatches(sender, [{ body: 'x'.repeat(50), messageId: 'big' }])).rejects.toThrow(/大きすぎて.*big/);
  });
});

type Handlers = Parameters<ReceiverLike['subscribe']>[0];
function fakeReceiver() {
  const settled: { op: string; id: unknown; options?: unknown }[] = [];
  let handlers: Handlers | undefined;
  let subscribeOptions: unknown;
  const closed: string[] = [];
  const receiver = {
    subscribe: (h: Handlers, o: unknown) => { handlers = h; subscribeOptions = o; return { close: async () => { closed.push('subscription'); } }; },
    completeMessage: async (m: ServiceBusReceivedMessage) => { settled.push({ op: 'complete', id: m.messageId }); },
    abandonMessage: async (m: ServiceBusReceivedMessage) => { settled.push({ op: 'abandon', id: m.messageId }); },
    deadLetterMessage: async (m: ServiceBusReceivedMessage, options: unknown) => { settled.push({ op: 'deadLetter', id: m.messageId, options }); },
    close: async () => { closed.push('receiver'); },
  };
  const deliver = (messageId: string, body: unknown) => handlers!.processMessage({ messageId, body, deliveryCount: 1 } as unknown as ServiceBusReceivedMessage);
  return { receiver: receiver as unknown as ReceiverLike, settled, deliver, closed, get options() { return subscribeOptions; }, get handlers() { return handlers!; } };
}
const quiet = { info: () => {}, warn: () => {}, error: () => {} };

describe('startProcessor', () => {
  it('成功は complete、恒久的な失敗は deadLetter、一時的な失敗は abandon', async () => {
    const r = fakeReceiver();
    const processor = startProcessor<{ kind: string }>(r.receiver, async (body) => {
      if (body.kind === 'bad') throw new PermanentMessageError('kind が不正', 'InvalidKind');
      if (body.kind === 'json') JSON.parse('{');
      if (body.kind === 'flaky') throw new Error('一時的に DB に接続できない');
    }, { maxConcurrentCalls: 4, log: quiet });
    expect(r.options).toEqual({ autoCompleteMessages: false, maxConcurrentCalls: 4 });
    for (const [id, kind] of [['m1', 'ok'], ['m2', 'bad'], ['m3', 'json'], ['m4', 'flaky']]) await r.deliver(id!, { kind });
    expect(r.settled.map((s) => [s.op, s.id])).toEqual([['complete', 'm1'], ['deadLetter', 'm2'], ['deadLetter', 'm3'], ['abandon', 'm4']]);
    expect(r.settled[1]!.options).toEqual({ deadLetterReason: 'InvalidKind', deadLetterErrorDescription: 'kind が不正' });
    expect((r.settled[2]!.options as { deadLetterReason: string }).deadLetterReason).toBe('SyntaxError');
    await processor.close();
    await processor.close();
    expect(r.closed).toEqual(['subscription', 'receiver']);
  });

  it('processError は onError に渡す', async () => {
    const r = fakeReceiver();
    const seen: string[] = [];
    startProcessor(r.receiver, async () => {}, { onError: (a) => { seen.push(`${a.errorSource}:${a.error.message}`); } });
    await r.handlers.processError({ error: new Error('lost'), errorSource: 'receive', entityPath: 'q', fullyQualifiedNamespace: 'ns', identifier: 'r1' });
    expect(seen).toEqual(['receive:lost']);
  });
});

describe('クライアントと終了', () => {
  it('名前空間の形式を検査する', () => {
    const cred = { getToken: async () => ({ token: 't', expiresOnTimestamp: 0 }) };
    expect(() => createServiceBusClient('my-ns', cred)).toThrow(/完全修飾名前空間/);
    expect(() => createServiceBusClient('Endpoint=sb://x.servicebus.windows.net/;SharedAccessKey=abc', cred)).toThrow();
    expect(createServiceBusClient('my-ns01.servicebus.windows.net', cred).fullyQualifiedNamespace).toBe('my-ns01.servicebus.windows.net');
  });
  it('shutdownServiceBus: 順に閉じ、固まったらタイムアウトで戻る', async () => {
    const order: string[] = [];
    expect(await shutdownServiceBus({ close: async () => { order.push('client'); } }, [{ close: async () => { order.push('processor'); } }])).toBe(true);
    expect(order).toEqual(['processor', 'client']);
    expect(await shutdownServiceBus({ close: async () => {} }, [{ close: () => new Promise(() => {}) }], 20)).toBe(false);
  });
});
