import { expect, it, vi } from 'vitest';
import { canonicalize } from '../scripts/catalog/biz-library/canonicalJson';
import { chunkText } from '../scripts/catalog/biz-library/chunkText';
import { answerGroundedSupport } from '../scripts/catalog/biz-library/groundedSupportChat';
import { maskPii } from '../scripts/catalog/biz-library/piiMask';
import { createSseParser, readSse, sseResponse, type SseMessage } from '../scripts/catalog/biz-library/sse';
import { runToolLoop } from '../scripts/catalog/biz-library/toolLoop';

it('SSE の厳密モードは完結した境界だけを確定する', () => {
  const seen: SseMessage[] = [];
  const parser = createSseParser((event) => seen.push(event), { dispatchOnEof: false });
  parser.push('id: 1\r\ndata: first\r');
  parser.push('\r\nid: 2\r\ndata: unfinished');
  parser.end();
  expect(seen).toEqual([{ event: 'message', id: '1', data: 'first' }]);
  const withFinalCr = createSseParser((event) => seen.push(event), { dispatchOnEof: false });
  withFinalCr.push('data: complete\r\r');
  withFinalCr.end();
  expect(seen.at(-1)?.data).toBe('complete');
});

it('SSE は複数行の合計上限と未完結行の上限を別々に検査する', async () => {
  const seen = vi.fn();
  const parser = createSseParser(seen, { maxEventChars: 16 });
  expect(() => parser.push('data: 123456789\ndata: 123456789\n\n')).toThrow('SSE event exceeds');
  expect(() => createSseParser(seen, { maxEventChars: 16 }).push('x'.repeat(17))).toThrow('SSE line exceeds');
  expect(seen).not.toHaveBeenCalled();
  const body = new ReadableStream<Uint8Array>();
  await expect(readSse(body, { maxEventChars: 0 }).next()).rejects.toThrow('invalid SSE event limit');
  expect(body.locked).toBe(false);
});

it('SSE 切断時は待機中の上流を中止してからイテレーターを閉じる', async () => {
  const controller = new AbortController();
  let started!: () => void;
  const pulling = new Promise<void>((resolve) => { started = resolve; });
  let closed = false;
  async function* events(): AsyncGenerator<SseMessage> {
    try {
      const aborted = new Promise<void>((resolve) => controller.signal.addEventListener('abort', () => resolve(), { once: true }));
      started();
      await aborted;
      yield { event: 'delta', data: 'discarded' };
    } finally { closed = true; }
  }
  const body = sseResponse(events(), { onCancel: () => controller.abort() }).body!;
  const reader = body.getReader();
  const pending = reader.read();
  await pulling;
  await reader.cancel();
  await expect(pending).resolves.toEqual({ done: true, value: undefined });
  expect(controller.signal.aborted && closed).toBe(true);
});

it('同じツールIDを含む応答は処理開始前に拒否できる', async () => {
  const run = vi.fn();
  await expect(runToolLoop(async () => ({
    id: 'fixture', type: 'message', role: 'assistant', model: 'fixture', stop_reason: 'tool_use',
    content: [
      { type: 'tool_use', id: 'same', name: 'write', input: {} },
      { type: 'tool_use', id: 'same', name: 'write', input: {} },
    ],
    usage: { input_tokens: 1, output_tokens: 1 },
  }), { write: { description: 'fixture', input_schema: {}, run } }, [], {
    rejectRepeatedToolIds: true,
  })).rejects.toThrow('repeated tool call ID');
  expect(run).not.toHaveBeenCalled();
});

it('ツールの明示的なnull引数は空オブジェクトに変換する前に検査する', async () => {
  const run = vi.fn();
  const base = { id: 'fixture', type: 'message' as const, role: 'assistant' as const, model: 'fixture',
    usage: { input_tokens: 1, output_tokens: 1 } };
  let turn = 0;
  await runToolLoop(async () => ++turn === 1 ? {
    ...base, stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'one', name: 'read', input: null as unknown as Record<string, unknown> }],
  } : { ...base, stop_reason: 'end_turn', content: [] }, {
    read: { description: 'fixture', input_schema: {}, validateInput: (input) => input !== null, run },
  }, []);
  expect(run).not.toHaveBeenCalled();
});

it('RAG問い合わせでは他テナントの本文をモデルへ渡さず、未知の出典を拒否する', async () => {
  const generate = vi.fn(async (_prompt: string) => ({ answer: '未検証の回答', sources: ['other'] }));
  const result = await answerGroundedSupport({ tenant: 'a', question: '配送はいつですか' }, {
    retrieve: async () => [
      { id: 'delivery', tenant: 'a', text: '通常2日' },
      { id: 'other', tenant: 'b', text: 'foreign-fixture' },
    ],
    generate,
  });
  expect(generate).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('通常2日'));
  expect(generate.mock.calls[0][0]).not.toContain('foreign-fixture');
  expect(result).toEqual({ kind: 'handoff', reason: 'invalid-evidence' });
});

it('マスクの名前空間は既定の表記を維持しつつ偽造済みの参照を拒否する', () => {
  expect(maskPii('a@example.com').text).toBe('[EMAIL_1]');
  const result = maskPii('a@example.com', undefined, { namespace: 'FixtureA1' });
  expect(result.text).toBe('[FixtureA1:EMAIL_1]');
  expect(result.restore(result.text)).toBe('a@example.com');
  expect(() => maskPii('[FixtureA1:EMAIL_1] a@example.com', undefined, { namespace: 'FixtureA1' })).toThrow('reserved mask');
});

it('短い最大文字数でも既定のオーバーラップを使える', () => {
  const chunks = chunkText('abcdefghijklmnop'.repeat(3), { maxChars: 16 });
  expect(chunks.length).toBeGreaterThan(1);
  expect(chunks.every(({ text }) => text.length <= 16)).toBe(true);
  expect(chunks.at(-1)?.end).toBe(48);
});

it('操作ハッシュのJSON正規化は疎配列を空配列へ変換しない', () => {
  expect(canonicalize([])).toBe('[]');
  expect(() => canonicalize(Array(1))).toThrow('sparse array');
});
