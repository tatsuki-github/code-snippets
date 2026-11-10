import { describe, expect, it, vi } from 'vitest';
import { planHttpByteRange } from '../scripts/catalog/biz-library/httpByteRange';
import { processSqsBatch } from '../scripts/catalog/biz-library/sqsBatch';
import { buildTeamsRequestCard, postTeamsWorkflowCard } from '../scripts/catalog/biz-library/teamsWorkflowCard';

describe('processSqsBatch', () => {
  const event = { Records: ['a', 'b', 'c', 'd'].map((messageId) => ({ messageId, body: '{}' })) };

  it('標準キューは非同期の失敗を記録して残りを処理する', async () => {
    const visited: string[] = [];
    const result = await processSqsBatch(event, async ({ messageId }) => {
      visited.push(messageId);
      if (messageId === 'b' || messageId === 'd') throw new Error('failed');
    }, 'standard');
    expect(visited).toEqual(['a', 'b', 'c', 'd']);
    expect(result.batchItemFailures).toEqual([{ itemIdentifier: 'b' }, { itemIdentifier: 'd' }]);
  });

  it('FIFO キューは最初の失敗から先を処理しない', async () => {
    const process = vi.fn(() => { throw new Error('failed'); });
    const result = await processSqsBatch(event, process, 'fifo');
    expect(process).toHaveBeenCalledExactlyOnceWith(event.Records[0]);
    expect(result.batchItemFailures.map((entry) => entry.itemIdentifier)).toEqual(['a', 'b', 'c', 'd']);
  });

  it.each(['', 'a'])('欠損・重複 ID (%j) があれば副作用の前に拒否する', async (messageId) => {
    const process = vi.fn();
    await expect(processSqsBatch({ Records: [...event.Records, { messageId, body: '{}' }] }, process, 'standard')).rejects.toThrow('messageId');
    expect(process).not.toHaveBeenCalled();
  });
});

describe('Teams Workflows cards', () => {
  const origin = 'https://requests.example.com';
  const request = { reference: 'R-1', summary: '[リンク](https://other.example)', detailUrl: origin + '/r/1' };

  it.each([
    'https://requests.example.com.attacker.example/r/1',
    'https://admin@requests.example.com/r/1',
    'blob:https://requests.example.com/r/1',
    'javascript:alert(1)',
  ])('許可オリジンの HTTPS 詳細 URL 以外を拒否する (%s)', (detailUrl) => {
    expect(() => buildTeamsRequestCard({ ...request, detailUrl }, origin)).toThrow('detail URL');
  });

  it('カードの操作リンクと本文を分離する', () => {
    const [{ content }] = buildTeamsRequestCard(request, origin).attachments;
    expect(content.body[2]).toEqual({ type: 'RichTextBlock', inlines: [{ type: 'TextRun', text: request.summary }] });
    expect(content.actions).toEqual([{ type: 'Action.OpenUrl', title: '申請を開く', url: request.detailUrl }]);
  });

  it('内部向けのWebhook URLは送信前に拒否する', async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    await expect(postTeamsWorkflowCard('https://127.0.0.1/trigger', buildTeamsRequestCard(request, origin), { fetchImpl })).rejects.toThrow('webhook URL');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('署名付きURLやレスポンス本文をエラーへ含めない', async () => {
    const card = buildTeamsRequestCard(request, origin);
    const url = 'https://workflow.example.com/trigger?sig=fixture';
    const failed = postTeamsWorkflowCard(url, card, {
      fetchImpl: async () => { throw new Error(url); },
    });
    await expect(failed).rejects.toMatchObject({ message: 'Teams Workflow request failed' });
    await expect(failed).rejects.not.toHaveProperty('cause');
    await expect(postTeamsWorkflowCard(url, card, {
      fetchImpl: async () => new Response(url, { status: 429 }),
    })).rejects.toMatchObject({ message: 'Teams Workflow returned HTTP 429' });
  });
});

describe('planHttpByteRange', () => {
  const plan = (range: string, options: Partial<Parameters<typeof planHttpByteRange>[0]> = {}) =>
    planHttpByteRange({ length: 10, method: 'GET', range, etag: '"v1"', ...options });

  it.each([
    ['bytes=2-', 2, 10],
    ['bytes=-4', 6, 10],
    ['bytes=-99999999999999999999', 0, 10],
    ['bytes=2-99999999999999999999', 2, 10],
    ['BYTES=9-9', 9, 10],
  ])('%s の両端とバイト数を返す', (range, start, endExclusive) => {
    expect(plan(range)).toMatchObject({
      status: 206, start, endExclusive, sendBody: true,
      headers: { 'content-length': String(endExclusive - start), 'content-range': `bytes ${start}-${endExclusive - 1}/10` },
    });
  });

  it.each(['bytes=10-', 'bytes=-0', 'bytes=99999999999999999999-'])('%s は416と全体サイズを返す', (range) => {
    expect(plan(range)).toMatchObject({ status: 416, sendBody: false, headers: { 'content-length': '0', 'content-range': 'bytes */10' } });
  });

  it.each(['bytes=5-3', 'bytes=1-2,4-5', 'items=0-2', 'bytes=-', 'bytes=' + '0'.repeat(257) + '-'])('%s を無視する', (range) => {
    expect(plan(range).status).toBe(200);
  });

  it('HEAD と空の表現は Range を無視する', () => {
    expect(plan('bytes=1-2', { method: 'HEAD' })).toMatchObject({ status: 200, sendBody: false, headers: { 'content-length': '10' } });
    expect(plan('bytes=-1', { length: 0 })).toMatchObject({ status: 200, endExclusive: 0 });
  });

  it('If-Range は強い ETag の完全一致だけで部分配信する', () => {
    expect(plan('bytes=1-2', { ifRange: '"v1"' }).status).toBe(206);
    expect(plan('bytes=1-2', { ifRange: '"v2"' }).status).toBe(200);
    expect(plan('bytes=1-2', { etag: 'W/"v1"', ifRange: 'W/"v1"' }).status).toBe(200);
    expect(plan('bytes=1-2', { ifRange: 'Tue, 10 Nov 2026 01:00:00 GMT' }).status).toBe(200);
  });
});
