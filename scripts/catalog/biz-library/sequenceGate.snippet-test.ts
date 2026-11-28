import { describe, expect, it } from 'vitest';
import { OrderedApplier, acceptIfNewer } from './sequenceGate';

describe('sequenceGate', () => {
  it('順番どおりに来たらそのまま適用', () => {
    const g = new OrderedApplier<string>();
    expect(g.handle('k', 1, 'a')).toEqual({ applied: ['a'], status: 'applied' });
    expect(g.handle('k', 2, 'b')).toEqual({ applied: ['b'], status: 'applied' });
  });
  it('1, 3, 2 の順に届いても 1 → 2 → 3 で適用（3 は待たされる）', () => {
    const g = new OrderedApplier<string>();
    const log: [number, string][] = [];
    const apply = (p: string, s: number) => log.push([s, p]);
    expect(g.handle('k', 1, 'a', apply).status).toBe('applied');
    expect(g.handle('k', 3, 'c', apply)).toEqual({ applied: [], status: 'buffered' });
    expect(g.gaps()).toEqual([{ key: 'k', waitingFor: 2, buffered: [3] }]);
    expect(g.handle('k', 2, 'b', apply)).toEqual({ applied: ['b', 'c'], status: 'applied' });
    expect(log).toEqual([[1, 'a'], [2, 'b'], [3, 'c']]);
    expect(g.gaps()).toEqual([]);
  });
  it('重複・古い番号・待たせ中の重複は捨てる', () => {
    const g = new OrderedApplier<string>();
    g.handle('k', 1, 'a');
    expect(g.handle('k', 1, 'a2').status).toBe('duplicate');
    g.handle('k', 3, 'c');
    expect(g.handle('k', 3, 'c2').status).toBe('duplicate');
    expect(g.handle('k', 0, 'old').status).toBe('duplicate');
  });
  it('キーごとに独立。最初の番号を変えられる', () => {
    const g = new OrderedApplier<string>({ firstSeq: 0 });
    expect(g.handle('a', 0, 'x').status).toBe('applied');
    expect(g.handle('b', 0, 'y').status).toBe('applied');
    expect(g.handle('a', 2, 'z').status).toBe('buffered');
    expect(g.handle('b', 1, 'w').status).toBe('applied');
  });
  it('バッファ上限を超えたら overflow（欠番が埋まらない異常の合図）', () => {
    const g = new OrderedApplier<number>({ maxBuffered: 2 });
    g.handle('k', 1, 1);
    expect(g.handle('k', 3, 3).status).toBe('buffered');
    expect(g.handle('k', 4, 4).status).toBe('buffered');
    expect(g.handle('k', 5, 5).status).toBe('overflow');
  });
  it('欠番を諦めて先へ進む（skipTo）', () => {
    const g = new OrderedApplier<string>();
    g.handle('k', 1, 'a');
    g.handle('k', 4, 'd');
    g.handle('k', 5, 'e');
    expect(g.skipTo('k')).toEqual(['d', 'e']);
    expect(g.handle('k', 6, 'f').status).toBe('applied');
    expect(g.skipTo('none')).toEqual([]);
  });
  it('apply が例外を投げたら番号は進まず、同じ番号を再送すれば再適用できる', () => {
    const g = new OrderedApplier<string>();
    expect(() => g.handle('k', 1, 'a', () => { throw new Error('boom'); })).toThrow('boom');
    expect(g.handle('k', 1, 'a').status).toBe('applied');
  });
  it('整数でない番号は例外。版の判定', () => {
    expect(() => new OrderedApplier().handle('k', 1.5, 1)).toThrow(RangeError);
    expect(acceptIfNewer(null, 1)).toBe(true);
    expect(acceptIfNewer(5, 5)).toBe(false);
    expect(acceptIfNewer(5, 4)).toBe(false);
    expect(acceptIfNewer(5, 6)).toBe(true);
  });
});
