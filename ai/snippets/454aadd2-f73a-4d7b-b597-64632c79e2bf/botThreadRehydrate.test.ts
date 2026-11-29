import { describe, expect, it } from 'vitest';
import { recoverBotThread } from './botThreadRehydrate';

const key = { adapter: 'slack', workspace: 'w1', thread: 't1' };
const saved = { ...key, version: 3, expiresAt: 2000, lastEventId: 'e9' };

describe('botThreadRehydrate', () => {
  it('保存が無ければ empty', () => {
    expect(recoverBotThread(key, null, 3, 1000)).toEqual({ kind: 'empty' });
  });
  it('版が合い期限内なら、最後のイベントの続きから再開する', () => {
    expect(recoverBotThread(key, saved, 3, 1999)).toEqual({ kind: 'resume', after: 'e9' });
  });
  it('期限切れ（境界を含む）・版の不一致は再認可', () => {
    expect(recoverBotThread(key, saved, 3, 2000)).toEqual({ kind: 'reauthorize' });
    expect(recoverBotThread(key, saved, 4, 1000)).toEqual({ kind: 'reauthorize' });
  });
  it('別スレッドの保存や壊れた保存は拒否する（他人の会話を復元しない）', () => {
    expect(() => recoverBotThread(key, { ...saved, thread: 't2' }, 3, 1000)).toThrow(TypeError);
    expect(() => recoverBotThread(key, { ...saved, workspace: 'w2' }, 3, 1000)).toThrow(TypeError);
    expect(() => recoverBotThread(key, { ...saved, lastEventId: '' }, 3, 1000)).toThrow(TypeError);
    expect(() => recoverBotThread({ ...key, thread: '' }, saved, 3, 1000)).toThrow(TypeError);
    expect(() => recoverBotThread(key, saved, 0, 1000)).toThrow(TypeError);
  });
});
