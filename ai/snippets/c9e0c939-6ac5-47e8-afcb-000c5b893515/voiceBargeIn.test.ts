import { describe, expect, it } from 'vitest';
import { planVoiceBargeIn } from './voiceBargeIn';

const playback = { responseId: 'resp-2', itemId: 'item-9', sentMs: 4200, playedMs: 2500, active: true };

describe('planVoiceBargeIn（音声応答の途中で利用者が話し始めたとき）', () => {
  it('再生中の応答が割り込まれたら、音声を捨てて、実際に聞こえた所（playedMs）で応答を切り詰める指示を返す', () => {
    expect(planVoiceBargeIn(playback, 'resp-2')).toEqual({ kind: 'interrupt', responseId: 'resp-2', clearAudio: true, truncate: { itemId: 'item-9', audioEndMs: 2500 } });
  });
  it('送信済みの長さ（sentMs）ではなく、再生済みの長さで切る（聞こえていない部分を会話の履歴に残さない）', () => {
    const r = planVoiceBargeIn(playback, 'resp-2');
    expect(r.kind === 'interrupt' && r.truncate.audioEndMs).toBe(2500);
  });
  it('古い応答（別の responseId）への割り込み・すでに再生が終わっている場合は ignore', () => {
    expect(planVoiceBargeIn(playback, 'resp-1')).toEqual({ kind: 'ignore' });
    expect(planVoiceBargeIn({ ...playback, active: false }, 'resp-2')).toEqual({ kind: 'ignore' });
  });
  it('再生済みが 0（まだ何も聞こえていない）でも切り詰める。再生が送信と同じ長さまで進んでいても可', () => {
    expect(planVoiceBargeIn({ ...playback, playedMs: 0 }, 'resp-2')).toMatchObject({ kind: 'interrupt', truncate: { audioEndMs: 0 } });
    expect(planVoiceBargeIn({ ...playback, playedMs: 4200 }, 'resp-2')).toMatchObject({ kind: 'interrupt', truncate: { audioEndMs: 4200 } });
  });
  it('不正な再生位置（再生済み > 送信済み・負・非整数）や ID なし・active が真偽値でない場合は TypeError（無視されない状態でも検査する）', () => {
    expect(() => planVoiceBargeIn({ ...playback, playedMs: 4201 }, 'resp-2')).toThrow(TypeError);
    expect(() => planVoiceBargeIn({ ...playback, playedMs: -1 }, 'resp-2')).toThrow(TypeError);
    expect(() => planVoiceBargeIn({ ...playback, sentMs: 1.5, playedMs: 1 }, 'resp-2')).toThrow(TypeError);
    expect(() => planVoiceBargeIn({ ...playback, responseId: '' }, '')).toThrow(TypeError);
    expect(() => planVoiceBargeIn({ ...playback, itemId: '' }, 'resp-2')).toThrow(TypeError);
    expect(() => planVoiceBargeIn({ ...playback, active: 'yes' as never }, 'resp-2')).toThrow(TypeError);
    expect(() => planVoiceBargeIn({ ...playback, playedMs: 9999, active: false }, 'resp-2')).toThrow(TypeError);
  });
});
