import { describe, expect, it } from 'vitest';
import { batchProgress, buildBatches, collectResults, retryPlan, toCustomId, type BatchResult } from './messageBatches';

const params = (n: number) => ({ model: 'claude-haiku-5-5', max_tokens: 100, messages: [{ role: 'user', content: 'x'.repeat(n) }] });

describe('toCustomId / buildBatches', () => {
  it('使える ID はそのまま、使えない ID は形式に合う一意な ID にする', () => {
    expect(toCustomId('order_123-A')).toBe('order_123-A');
    const a = toCustomId('注文/1');
    const b = toCustomId('注文/2');
    expect(a).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
    expect(a).not.toBe(b);
    expect(toCustomId('x'.repeat(100))).toMatch(/^[a-zA-Z0-9_-]{1,64}$/); // 長すぎる ID も 64 文字以内に
  });
  it('件数・バイト数の上限で分け、対応表を返す', () => {
    const items = Array.from({ length: 25 }, (_, i) => ({ id: `item-${i}` }));
    const r = buildBatches(items, { id: (x) => x.id, params: () => params(10), maxRequests: 10 });
    expect(r.batches.map((b) => b.length)).toEqual([10, 10, 5]);
    expect(r.idMap['item-0']).toBe('item-0');
    const bySize = buildBatches(items, { id: (x) => x.id, params: () => params(400), maxBytes: 2000 });
    expect(bySize.batches.length).toBeGreaterThan(3);
    for (const b of bySize.batches) expect(new TextEncoder().encode(JSON.stringify(b)).length).toBeLessThanOrEqual(2000);
  });
  it('重複・バッチで使えないパラメータ・大きすぎる 1 件はエラー', () => {
    expect(() => buildBatches([{ id: 'a' }, { id: 'a' }], { id: (x) => x.id, params: () => params(1) })).toThrow(/重複/);
    expect(() => buildBatches([{ id: 'a' }], { id: (x) => x.id, params: () => ({ ...params(1), stream: true }) })).toThrow(/stream/);
    expect(() => buildBatches([{ id: 'a' }], { id: (x) => x.id, params: () => ({ ...params(1), max_tokens: 0 }) })).toThrow(/max_tokens: 0/);
    expect(() => buildBatches([{ id: 'a' }], { id: (x) => x.id, params: () => params(5000), maxBytes: 1000 })).toThrow(/大きすぎます/);
  });
});

describe('collectResults / retryPlan', () => {
  const { idMap } = buildBatches(['a', 'b', 'c', 'd', 'e', '文書/f'].map((id) => ({ id })), { id: (x) => x.id, params: () => params(1) });
  const fId = Object.keys(idMap).find((k) => idMap[k] === '文書/f')!;
  const results: BatchResult[] = [
    { custom_id: 'c', result: { type: 'errored', error: { type: 'error', error: { type: 'invalid_request_error', message: 'max_tokens too large' } } } },
    { custom_id: fId, result: { type: 'succeeded', message: { content: [{ type: 'thinking' }, { type: 'text', text: '途中' }], stop_reason: 'max_tokens', usage: { input_tokens: 5, output_tokens: 100 } } } },
    { custom_id: 'a', result: { type: 'succeeded', message: { content: [{ type: 'text', text: '請求' }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 2, cache_read_input_tokens: 8, cache_creation_input_tokens: null } } } },
    { custom_id: 'b', result: { type: 'errored', error: { type: 'error', error: { type: 'overloaded_error' } } } },
    { custom_id: 'd', result: { type: 'expired' } },
    { custom_id: 'a', result: { type: 'succeeded', message: { content: [{ type: 'text', text: '重複' }] } } },
  ];
  it('順不同の結果を元の ID に戻し、種類ごとに分けて使用量を合計する', async () => {
    async function* stream() {
      yield* results;
    }
    const c = await collectResults(stream(), idMap);
    expect(c.succeeded).toEqual([{ id: '文書/f', text: '途中', stopReason: 'max_tokens' }, { id: 'a', text: '請求', stopReason: 'end_turn' }]);
    expect(c.errored).toEqual([{ id: 'c', errorType: 'invalid_request_error', message: 'max_tokens too large' }, { id: 'b', errorType: 'overloaded_error', message: '' }]);
    expect([c.expired, c.canceled, c.missing]).toEqual([['d'], [], ['e']]);
    expect(c.usage).toEqual({ input_tokens: 15, output_tokens: 102, cache_read_input_tokens: 8, cache_creation_input_tokens: 0 });
    expect(retryPlan(c)).toEqual({ retry: ['b', 'd', 'e'], needsFix: [{ id: 'c', errorType: 'invalid_request_error', message: 'max_tokens too large' }], truncated: ['文書/f'] });
  });
  it('依頼していない custom_id はエラー', async () => {
    await expect(collectResults([{ custom_id: 'zzz', result: { type: 'expired' } }], idMap)).rejects.toThrow(/依頼していない/);
  });
  it('batchProgress', () => {
    expect(batchProgress({ processing_status: 'ended', request_counts: { processing: 0, succeeded: 8, errored: 1, canceled: 0, expired: 1 } })).toEqual({ ended: true, total: 10, done: 10, ratio: 1 });
    expect(batchProgress({ processing_status: 'in_progress', request_counts: { processing: 3, succeeded: 1, errored: 0, canceled: 0, expired: 0 } }).ratio).toBe(0.25);
  });
});
