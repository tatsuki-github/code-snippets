import { describe, expect, it } from 'vitest';
import { processSqsBatch } from './sqsBatch';

const rec = (id: string) => ({ messageId: id, body: 'b' + id });

describe('sqsBatch', () => {
  it('標準キュー: 失敗したメッセージだけを返し、他は処理を続ける', async () => {
    const seen: string[] = [];
    const r = await processSqsBatch({ Records: [rec('1'), rec('2'), rec('3')] }, (x) => { seen.push(x.messageId); if (x.messageId === '2') throw new Error('boom'); }, 'standard');
    expect(r).toEqual({ batchItemFailures: [{ itemIdentifier: '2' }] });
    expect(seen).toEqual(['1', '2', '3']);
  });
  it('FIFO: 最初の失敗以降は処理せず、順序を守るためすべて失敗として返す', async () => {
    const seen: string[] = [];
    const r = await processSqsBatch({ Records: [rec('1'), rec('2'), rec('3'), rec('4')] }, (x) => { seen.push(x.messageId); if (x.messageId === '2') throw new Error('boom'); }, 'fifo');
    expect(r.batchItemFailures.map((f) => f.itemIdentifier)).toEqual(['2', '3', '4']);
    expect(seen).toEqual(['1', '2']);
  });
  it('非同期の失敗（reject）も同様に扱う。1 件ずつ順番に処理する', async () => {
    let running = 0, maxRunning = 0;
    const r = await processSqsBatch({ Records: [rec('1'), rec('2'), rec('3')] }, async (x) => {
      running++; maxRunning = Math.max(maxRunning, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running--;
      if (x.messageId === '1') throw new Error('late');
    }, 'standard');
    expect(r.batchItemFailures).toEqual([{ itemIdentifier: '1' }]);
    expect(maxRunning).toBe(1);
  });
  it('すべて成功・レコードなしなら失敗は空', async () => {
    expect(await processSqsBatch({ Records: [rec('1')] }, () => undefined, 'fifo')).toEqual({ batchItemFailures: [] });
    expect(await processSqsBatch({ Records: [] }, () => { throw new Error('unused'); }, 'standard')).toEqual({ batchItemFailures: [] });
  });
  it('messageId が無い・空・重複しているバッチは、処理を始める前に拒否する', async () => {
    let called = 0;
    const fn = () => { called++; };
    await expect(processSqsBatch({ Records: [rec('1'), rec('1')] }, fn, 'standard')).rejects.toThrow(TypeError);
    await expect(processSqsBatch({ Records: [{ messageId: ' ', body: '' }] }, fn, 'standard')).rejects.toThrow(TypeError);
    await expect(processSqsBatch({ Records: [{ body: 'x' } as never] }, fn, 'standard')).rejects.toThrow(TypeError);
    expect(called).toBe(0);
  });
});
