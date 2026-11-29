import { describe, expect, it } from 'vitest';
import { commitChatReply } from './chatReplyCommit';

const chat = () => ({ revision: 3, turns: [{ requestId: 'r1', state: 'complete' as const, reply: 'done' }, { requestId: 'r2', state: 'pending' as const }] });

describe('chatReplyCommit', () => {
  it('未回答のターンに返信を確定し、版を 1 つ進める（元の履歴は変えない）', () => {
    const c = chat();
    const r = commitChatReply(c, 'r2', 3, 'こんにちは');
    expect(r.kind).toBe('committed');
    if (r.kind === 'committed') {
      expect(r.chat.revision).toBe(4);
      expect(r.chat.turns[1]).toEqual({ requestId: 'r2', state: 'complete', reply: 'こんにちは' });
    }
    expect(c.turns[1]).toEqual({ requestId: 'r2', state: 'pending' });
  });
  it('同じ返信の再送は duplicate（二重に書かない）、違う内容の再送は拒否', () => {
    expect(commitChatReply(chat(), 'r1', 3, 'done').kind).toBe('duplicate');
    expect(() => commitChatReply(chat(), 'r1', 3, 'other')).toThrow('Conflicting');
  });
  it('版が古い（他の更新が先に入った）なら stale', () => {
    expect(commitChatReply(chat(), 'r2', 2, 'x').kind).toBe('stale');
  });
  it('未知・重複した requestId、空・長すぎる返信は拒否する', () => {
    expect(() => commitChatReply(chat(), 'nope', 3, 'x')).toThrow('Unknown');
    const dup = { revision: 1, turns: [{ requestId: 'a', state: 'pending' as const }, { requestId: 'a', state: 'pending' as const }] };
    expect(() => commitChatReply(dup, 'a', 1, 'x')).toThrow('duplicate');
    expect(() => commitChatReply(chat(), 'r2', 3, '  ')).toThrow(TypeError);
    expect(() => commitChatReply(chat(), 'r2', 3, 'x'.repeat(20_001))).toThrow(TypeError);
  });
});
