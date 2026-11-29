import { describe, expect, it } from 'vitest';
import { selectChatLocaleQueue } from './chatLocaleQueue';

const q = (id: string, locale: string, backlog: number, enabled = true) => ({ id, locale, enabled, backlog });
const queues = [q('ja-1', 'ja', 5), q('ja-2', 'ja', 2), q('en-1', 'en', 0)];

describe('chatLocaleQueue', () => {
  it('Accept-Language の希望に合う言語で、受付中のうち待ちが最も少ない窓口を選ぶ', () => {
    expect(selectChatLocaleQueue('ja,en;q=0.5', queues)).toEqual({ kind: 'queue', locale: 'ja', queue: 'ja-2' });
    expect(selectChatLocaleQueue('en', queues)).toEqual({ kind: 'queue', locale: 'en', queue: 'en-1' });
  });
  it('待ちが同数なら ID の順で決める（同じ入力なら常に同じ窓口）', () => {
    expect(selectChatLocaleQueue('ja', [q('b', 'ja', 1), q('a', 'ja', 1)])).toEqual({ kind: 'queue', locale: 'ja', queue: 'a' });
  });
  it('停止中の窓口は選ばない。その言語の窓口がすべて停止中なら、言語つきの一次振り分け（triage）', () => {
    expect(selectChatLocaleQueue('ja', [q('ja-1', 'ja', 0, false), q('en-1', 'en', 0)])).toEqual({ kind: 'triage', locale: 'ja' });
    expect(selectChatLocaleQueue('ja', [q('ja-1', 'ja', 9), q('ja-2', 'ja', 0, false)])).toMatchObject({ queue: 'ja-1' });
  });
  it('対応していない言語だけを希望している場合は、言語なしの一次振り分け', () => {
    expect(selectChatLocaleQueue('fr', queues)).toEqual({ kind: 'triage', locale: null });
    expect(selectChatLocaleQueue('fr', [])).toEqual({ kind: 'triage', locale: null });
  });
  it('希望の指定が無ければ、最初の窓口の言語を使う', () => {
    expect(selectChatLocaleQueue(null, queues)).toMatchObject({ kind: 'queue', locale: 'ja' });
  });
  it('窓口の ID の重複・不正な待ち件数は拒否する', () => {
    expect(() => selectChatLocaleQueue('ja', [q('a', 'ja', 1), q('a', 'en', 1)])).toThrow('Invalid support queue');
    expect(() => selectChatLocaleQueue('ja', [q('a', 'ja', -1)])).toThrow(TypeError);
    expect(() => selectChatLocaleQueue('ja', [q('', 'ja', 1)])).toThrow(TypeError);
    expect(() => selectChatLocaleQueue('ja', [{ ...q('a', 'ja', 1), enabled: 'yes' as never }])).toThrow(TypeError);
  });
});
