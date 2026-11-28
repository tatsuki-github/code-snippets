import {
  ChangeMessageVisibilityCommand, DeleteMessageBatchCommand, ReceiveMessageCommand, SQSClient, type Message,
} from '@aws-sdk/client-sqs';
import { describe, expect, it } from 'vitest';
import { chunkSqsBatch, runConsumer, sendMessages, sqsMessageSize, type OutgoingMessage } from './awsSqsQueue';

type Cmd = { input: Record<string, unknown> };
const STD = 'https://sqs.ap-northeast-1.amazonaws.com/123456789012/jobs';
const FIFO = `${STD}.fifo`;

/** send をコマンドの型で振り分ける偽物に差し替えた SQSClient（資格情報は使われない）。 */
function fakeSqs(handler: (cmd: Cmd, opts?: { abortSignal?: AbortSignal }) => unknown) {
  const c = new SQSClient({ region: 'ap-northeast-1', credentials: { accessKeyId: 'AKIDTESTONLY', secretAccessKey: 'test-only-secret' } });
  const calls: Cmd[] = [];
  (c as unknown as { send: (cmd: Cmd, opts?: { abortSignal?: AbortSignal }) => Promise<unknown> }).send = async (cmd, opts) => { calls.push(cmd); return handler(cmd, opts); };
  return { c, calls };
}
const entries = (cmd: Cmd) => cmd.input.Entries as Record<string, unknown>[];

describe('chunkSqsBatch', () => {
  it('10 件ごと、かつ合計サイズの上限で分ける', () => {
    const msgs: OutgoingMessage[] = Array.from({ length: 23 }, (_, i) => ({ body: `m${i}` }));
    expect(chunkSqsBatch(msgs).map((c) => c.length)).toEqual([10, 10, 3]);
    const big = Array.from({ length: 4 }, () => ({ body: 'x'.repeat(100 * 1024) }));
    expect(chunkSqsBatch(big).map((c) => c.length)).toEqual([2, 2]);
    expect(() => chunkSqsBatch([{ body: 'x'.repeat(256 * 1024 + 1) }])).toThrow(RangeError);
    expect(sqsMessageSize({ body: 'あ', attributes: { k: 'v' } })).toBe(3 + 1 + 6 + 1);
  });
});

describe('sendMessages', () => {
  it('サーバー側の失敗だけ再送し、SenderFault は failed に返す', async () => {
    let n = 0;
    const { c, calls } = fakeSqs((cmd) => {
      const es = entries(cmd);
      if (n++ === 0) return { Successful: es.slice(2).map((e) => ({ Id: e.Id })), Failed: [{ Id: '0', SenderFault: false, Code: 'InternalError' }, { Id: '1', SenderFault: true, Code: 'InvalidParameterValue', Message: 'bad' }] };
      return { Successful: es.map((e) => ({ Id: e.Id })), Failed: [] };
    });
    const r = await sendMessages(c, STD, [{ body: 'a' }, { body: 'b' }, { body: 'c', attributes: { type: 'x' } }], { sleep: async () => {} });
    expect(r.sent).toBe(2);
    expect(r.failed).toEqual([{ message: { body: 'b' }, code: 'InvalidParameterValue', reason: 'bad' }]);
    expect(calls).toHaveLength(2);
    expect(entries(calls[1]!).map((e) => e.MessageBody)).toEqual(['a']);
    expect(entries(calls[0]!)[2]!.MessageAttributes).toEqual({ type: { DataType: 'String', StringValue: 'x' } });
  });
  it('FIFO は MessageGroupId / MessageDeduplicationId を付け、groupId が無ければ送らない', async () => {
    const { c, calls } = fakeSqs((cmd) => ({ Successful: entries(cmd).map((e) => ({ Id: e.Id })) }));
    await sendMessages(c, FIFO, [{ body: 'a', groupId: 'user-1', deduplicationId: 'evt-1' }]);
    expect(entries(calls[0]!)[0]).toMatchObject({ MessageGroupId: 'user-1', MessageDeduplicationId: 'evt-1' });
    expect(entries(calls[0]!)[0]!.DelaySeconds).toBeUndefined();
    await expect(sendMessages(c, FIFO, [{ body: 'b' }])).rejects.toThrow(/groupId/);
  });
});

describe('runConsumer', () => {
  it('ロングポーリングで受け、成功分だけ DeleteMessageBatch、処理中は可視性を延長し、abort で止まる', async () => {
    const ac = new AbortController();
    let receives = 0;
    const { c, calls } = fakeSqs((cmd, opts) => {
      if (cmd instanceof ReceiveMessageCommand) {
        expect(opts?.abortSignal).toBe(ac.signal);
        if (receives++ > 0) { ac.abort(); return { Messages: [] }; }
        return { Messages: [{ MessageId: '1', ReceiptHandle: 'r1', Body: 'ok' }, { MessageId: '2', ReceiptHandle: 'r2', Body: 'ng' }, { MessageId: '3', ReceiptHandle: 'r3', Body: 'slow' }] };
      }
      if (cmd instanceof DeleteMessageBatchCommand) return { Successful: [], Failed: [] };
      return {};
    });
    const errors: unknown[] = [];
    await runConsumer(c, STD, async (m: Message) => {
      if (m.Body === 'ng') throw new Error('処理失敗');
      if (m.Body === 'slow') await new Promise((r) => setTimeout(r, 40));
    }, { signal: ac.signal, visibilityTimeout: 60, heartbeatIntervalMs: 10, onError: (e) => errors.push(e) });
    const recv = calls.find((x) => x instanceof ReceiveMessageCommand)!;
    expect(recv.input).toMatchObject({ WaitTimeSeconds: 20, MaxNumberOfMessages: 10, VisibilityTimeout: 60 });
    const del = calls.filter((x) => x instanceof DeleteMessageBatchCommand);
    expect(del).toHaveLength(1);
    expect(entries(del[0]!).map((e) => e.ReceiptHandle).sort()).toEqual(['r1', 'r3']);
    const ext = calls.filter((x) => x instanceof ChangeMessageVisibilityCommand);
    expect(ext.length).toBeGreaterThanOrEqual(2);
    expect(ext.every((x) => x.input.ReceiptHandle === 'r3' && x.input.VisibilityTimeout === 60)).toBe(true);
    expect(errors).toHaveLength(1);
  });
  it('FIFO は順に処理し、失敗したグループの後続は処理も削除もしない', async () => {
    const ac = new AbortController();
    const msg = (id: string, g: string): Message => ({ MessageId: id, ReceiptHandle: `r${id}`, Body: id, Attributes: { MessageGroupId: g } });
    let first = true;
    const { c, calls } = fakeSqs((cmd) => {
      if (cmd instanceof ReceiveMessageCommand) {
        if (!first) { ac.abort(); return {}; }
        first = false;
        return { Messages: [msg('1', 'A'), msg('2', 'B'), msg('3', 'A'), msg('4', 'B')] };
      }
      return { Failed: [] };
    });
    const seen: string[] = [];
    await runConsumer(c, FIFO, async (m) => { seen.push(m.Body!); if (m.Body === '1') throw new Error('x'); }, { signal: ac.signal, onError: () => {} });
    expect(seen).toEqual(['1', '2', '4']);
    const del = calls.find((x) => x instanceof DeleteMessageBatchCommand)!;
    expect(entries(del).map((e) => e.ReceiptHandle)).toEqual(['r2', 'r4']);
  });
  it('受信中に abort されたら（中断のエラーでも）静かに終わる', async () => {
    const ac = new AbortController();
    const { c } = fakeSqs(() => { ac.abort(); throw Object.assign(new Error('Request aborted'), { name: 'AbortError' }); });
    const errors: unknown[] = [];
    await runConsumer(c, STD, async () => {}, { signal: ac.signal, onError: (e) => errors.push(e) });
    expect(errors).toHaveLength(0);
  });
});
