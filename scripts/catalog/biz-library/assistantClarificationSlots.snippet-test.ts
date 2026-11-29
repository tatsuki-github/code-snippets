import { describe, expect, it } from 'vitest';
import { clarifyAssistantTask } from './assistantClarificationSlots';

const fields = [
  { id: 'room', question: 'どの会議室？', options: ['A', 'B'] },
  { id: 'time', question: '何時から？', options: ['10:00', '14:00'] },
];

describe('assistantClarificationSlots', () => {
  it('候補がちょうど 1 つに定まった項目は確定し、すべて定まれば ready', () => {
    expect(clarifyAssistantTask(fields, { room: ['A'], time: ['14:00', '14:00'] })).toEqual({ state: 'ready', values: { room: 'A', time: '14:00' } });
  });
  it('候補が無い・複数ある・選択肢にない項目は質問を返す', () => {
    expect(clarifyAssistantTask(fields, { room: ['A', 'B'] })).toEqual({ state: 'clarify', questions: [{ id: 'room', question: 'どの会議室？' }, { id: 'time', question: '何時から？' }] });
    expect(clarifyAssistantTask(fields, { room: ['C'], time: ['10:00'] })).toEqual({ state: 'clarify', questions: [{ id: 'room', question: 'どの会議室？' }] });
  });
  it('候補の鍵がプロトタイプ由来の名前でも誤って拾わない', () => {
    const r = clarifyAssistantTask([{ id: 'constructor', question: 'q', options: ['x'] }], {});
    expect(r.state).toBe('clarify');
  });
  it('項目の定義の誤り・壊れた候補は拒否する', () => {
    expect(() => clarifyAssistantTask([fields[0]!, fields[0]!], {})).toThrow('Invalid clarification schema');
    expect(() => clarifyAssistantTask([{ id: 'a', question: 'q', options: [] }], {})).toThrow();
    expect(() => clarifyAssistantTask([fields[0]!], { room: [1 as never] })).toThrow(TypeError);
  });
});
