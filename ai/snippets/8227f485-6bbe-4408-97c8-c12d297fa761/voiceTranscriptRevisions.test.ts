import { describe, expect, it } from 'vitest';
import { assembleVoiceTranscript } from './voiceTranscriptRevisions';

const seg = (id: string, revision: number, startMs: number, endMs: number, text: string, final = true) => ({ id, revision, startMs, endMs, final, text });

describe('voiceTranscriptRevisions', () => {
  it('同じ区間の更新（認識結果の修正）は、最新の版だけを採用する', () => {
    expect(assembleVoiceTranscript([seg('a', 1, 0, 500, 'こん', false), seg('a', 2, 0, 800, 'こんにちは')])).toEqual([{ id: 'a', startMs: 0, endMs: 800, text: 'こんにちは' }]);
  });
  it('版の到着順が逆でも、最新の版を採用する', () => {
    expect(assembleVoiceTranscript([seg('a', 2, 0, 800, '確定'), seg('a', 1, 0, 500, '暫定', false)])[0]!.text).toBe('確定');
  });
  it('最新の版がまだ確定していない区間・空の文字起こしは出さない', () => {
    expect(assembleVoiceTranscript([seg('a', 1, 0, 500, '確定'), seg('a', 2, 0, 600, '修正中', false)])).toEqual([]);
    expect(assembleVoiceTranscript([seg('b', 1, 0, 500, '  ')])).toEqual([]);
  });
  it('開始時刻・終了時刻・ID の順に並べる', () => {
    const r = assembleVoiceTranscript([seg('c', 1, 1000, 1500, '三'), seg('a', 1, 0, 400, '一'), seg('b', 1, 0, 300, '零')]);
    expect(r.map((x) => x.text)).toEqual(['零', '一', '三']);
  });
  it('同じ ID・版の重複は同じ内容なら 1 つ、内容が違えば拒否する', () => {
    expect(assembleVoiceTranscript([seg('a', 1, 0, 1, 'x'), seg('a', 1, 0, 1, 'x')])).toHaveLength(1);
    expect(() => assembleVoiceTranscript([seg('a', 1, 0, 1, 'x'), seg('a', 1, 0, 1, 'y')])).toThrow('Conflicting');
  });
  it('不正な区間（版 0・終了が開始より前・ID なし）は拒否する', () => {
    expect(() => assembleVoiceTranscript([seg('a', 0, 0, 1, 'x')])).toThrow(TypeError);
    expect(() => assembleVoiceTranscript([seg('a', 1, 5, 1, 'x')])).toThrow(TypeError);
    expect(() => assembleVoiceTranscript([seg('', 1, 0, 1, 'x')])).toThrow(TypeError);
    expect(assembleVoiceTranscript([])).toEqual([]);
  });
});
