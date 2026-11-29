import { describe, expect, it } from 'vitest';
import { authorizeA2ATaskInput } from './a2aTaskInputResume';

const waiting = { task: 't1', context: 'c1', owner: 'alice', revision: 3, state: 'input-required', request: 'q1' };
const reply = (over = {}) => ({ task: 't1', context: 'c1', actor: 'alice', revision: 3, request: 'q1', text: 'はい、承認します', ...over });

describe('a2aTaskInputResume', () => {
  it('入力待ちのタスクの持ち主が、同じ質問・同じ版に返信したら受け付ける（重複排除キーつき）', () => {
    expect(authorizeA2ATaskInput(waiting, reply())).toEqual({ key: '["t1","q1",3]', text: 'はい、承認します' });
  });
  it('別人・別の質問・古い版・別のタスクや文脈からの返信は拒否する', () => {
    for (const bad of [{ actor: 'mallory' }, { request: 'q0' }, { revision: 2 }, { task: 't2' }, { context: 'c2' }])
      expect(() => authorizeA2ATaskInput(waiting, reply(bad)), JSON.stringify(bad)).toThrow('Stale or unauthorized');
  });
  it('入力待ちでないタスクへの返信は拒否する', () => {
    expect(() => authorizeA2ATaskInput({ ...waiting, state: 'working' }, reply())).toThrow('Stale or unauthorized');
  });
  it('空・空白だけ・長すぎる本文は拒否する', () => {
    expect(() => authorizeA2ATaskInput(waiting, reply({ text: '  ' }))).toThrow('Invalid A2A input text');
    expect(() => authorizeA2ATaskInput(waiting, reply({ text: 'x'.repeat(4001) }))).toThrow(TypeError);
    expect(authorizeA2ATaskInput(waiting, reply({ text: 'x'.repeat(4000) })).text).toHaveLength(4000);
  });
  it('待ち状態の記録が壊れていれば拒否する', () => {
    expect(() => authorizeA2ATaskInput({ ...waiting, owner: '' }, reply({ actor: '' }))).toThrow('Invalid A2A wait state');
    expect(() => authorizeA2ATaskInput({ ...waiting, revision: 0 }, reply({ revision: 0 }))).toThrow('Invalid A2A wait state');
  });
});
