import { describe, expect, it } from 'vitest';
import { updateAssistantWatchlist } from './assistantWatchlistChanges';

const entry = (id: string, value: string | null, at: number, misses = 0) => ({ id, value, at, misses });
const obs = (id: string, value: string | null, at: number) => ({ id, value, at });

describe('assistantWatchlistChanges', () => {
  it('値が変わったら、変更（前→後）として返し、状態を更新する', () => {
    const r = updateAssistantWatchlist([entry('a', '100', 1)], [obs('a', '120', 2)], 3);
    expect(r.changes).toEqual([{ id: 'a', from: '100', to: '120' }]);
    expect(r.state).toEqual([entry('a', '120', 2)]);
  });
  it('初めて見る項目は、変更ではなく登録だけ（初回を「変化」にしない）', () => {
    const r = updateAssistantWatchlist([], [obs('new', 'v', 5)], 3);
    expect(r.changes).toEqual([]);
    expect(r.state).toEqual([entry('new', 'v', 5)]);
  });
  it('値が変わらなければ変更なし', () => {
    expect(updateAssistantWatchlist([entry('a', 'x', 1)], [obs('a', 'x', 2)], 3).changes).toEqual([]);
  });
  it('観測できなかった（null）回数が上限に達するまでは、前の値を保って変更にしない（一時的な取得失敗で誤通知しない）', () => {
    let s = [entry('a', 'x', 1)];
    let r = updateAssistantWatchlist(s, [obs('a', null, 2)], 3);
    expect(r.changes).toEqual([]);
    expect(r.state[0]).toMatchObject({ value: 'x', misses: 1 });
    r = updateAssistantWatchlist(r.state, [obs('a', null, 3)], 3);
    expect(r.changes).toEqual([]);
    expect(r.state[0]).toMatchObject({ value: 'x', misses: 2 });
    r = updateAssistantWatchlist(r.state, [obs('a', null, 4)], 3);
    expect(r.changes).toEqual([{ id: 'a', from: 'x', to: null }]);
    expect(r.state[0]).toMatchObject({ value: null, misses: 3 });
  });
  it('値が見えたら失敗回数をリセットする', () => {
    const r = updateAssistantWatchlist([entry('a', 'x', 1, 2)], [obs('a', 'x', 2)], 3);
    expect(r.state[0]!.misses).toBe(0);
  });
  it('古い（または同時刻の）観測は無視する', () => {
    const r = updateAssistantWatchlist([entry('a', 'x', 5)], [obs('a', 'old', 5), obs('a', 'older', 3)], 3);
    expect(r.changes).toEqual([]);
    expect(r.state[0]!.value).toBe('x');
  });
  it('重複した項目・不正な観測・不正な上限は拒否する', () => {
    expect(() => updateAssistantWatchlist([entry('a', 'x', 1), entry('a', 'y', 1)], [], 3)).toThrow('Duplicate');
    expect(() => updateAssistantWatchlist([], [obs('', 'x', 1)], 3)).toThrow(TypeError);
    expect(() => updateAssistantWatchlist([], [], 0)).toThrow(TypeError);
  });
});
