import { describe, expect, it } from 'vitest';
import { detectVoiceUtterances } from './voiceVadHysteresis';

/** 20ms ごとのフレームを作る（speech の並びを渡す） */
const frames = (...levels: number[]) => levels.map((speech, i) => ({ at: i * 20, speech }));

describe('detectVoiceUtterances（発話の開始・終了をチャタリングなしで検出）', () => {
  it('高い値（0.6 以上）が 3 フレーム続いたら開始（最初の高いフレームの時刻）。低い値（0.3 以下）が 4 フレーム続いたら終了（最初の低いフレームの時刻）', () => {
    const r = detectVoiceUtterances(frames(0, 0.7, 0.8, 0.9, 0.9, 0.1, 0.1, 0.1, 0.1));
    expect(r).toEqual({ events: [{ kind: 'start', at: 20 }, { kind: 'end', at: 100 }], active: false });
  });
  it('開始の条件に足りない（高いフレームが 2 つで途切れる）うちは何も起きない', () => {
    expect(detectVoiceUtterances(frames(0.7, 0.7, 0.1, 0.7, 0.7, 0.1))).toEqual({ events: [], active: false });
  });
  it('発話中の一瞬の途切れ（低いフレームが 3 つ以下）では終わらない', () => {
    const r = detectVoiceUtterances(frames(0.9, 0.9, 0.9, 0.1, 0.1, 0.1, 0.9, 0.9));
    expect(r).toEqual({ events: [{ kind: 'start', at: 0 }], active: true });
  });
  it('中間の値（0.3 超 0.6 未満）はどちらにも数えず、連続を切る', () => {
    expect(detectVoiceUtterances(frames(0.7, 0.7, 0.5, 0.7)).events).toEqual([]); // 0.5 で連続が切れる
    const r = detectVoiceUtterances(frames(0.9, 0.9, 0.9, 0.1, 0.1, 0.1, 0.5, 0.1, 0.1, 0.1, 0.1));
    expect(r.events).toEqual([{ kind: 'start', at: 0 }, { kind: 'end', at: 140 }]);
  });
  it('境界の値: 0.6 ちょうどは高い、0.3 ちょうどは低い', () => {
    expect(detectVoiceUtterances(frames(0.6, 0.6, 0.6)).events).toEqual([{ kind: 'start', at: 0 }]);
    expect(detectVoiceUtterances(frames(0.6, 0.6, 0.6, 0.3, 0.3, 0.3, 0.3)).events.at(-1)).toEqual({ kind: 'end', at: 60 });
  });
  it('複数の発話を順に検出する。末尾で発話中なら active: true', () => {
    const r = detectVoiceUtterances(frames(0.9, 0.9, 0.9, 0.1, 0.1, 0.1, 0.1, 0, 0.9, 0.9, 0.9));
    expect(r.events.map((e) => e.kind)).toEqual(['start', 'end', 'start']);
    expect(r.active).toBe(true);
  });
  it('空の入力は何もない。フレームが 20ms 刻みでない・負の時刻・範囲外の値は TypeError', () => {
    expect(detectVoiceUtterances([])).toEqual({ events: [], active: false });
    expect(() => detectVoiceUtterances([{ at: 0, speech: 0.5 }, { at: 30, speech: 0.5 }])).toThrow(TypeError);
    expect(() => detectVoiceUtterances([{ at: 0, speech: 0.5 }, { at: 20, speech: 0.5 }, { at: 20, speech: 0.5 }])).toThrow(TypeError);
    expect(() => detectVoiceUtterances([{ at: -20, speech: 0.5 }])).toThrow(TypeError);
    expect(() => detectVoiceUtterances([{ at: 0, speech: 1.1 }])).toThrow(TypeError);
    expect(() => detectVoiceUtterances([{ at: 0, speech: -0.1 }])).toThrow(TypeError);
    expect(() => detectVoiceUtterances([{ at: 0, speech: Number.NaN }])).toThrow(TypeError);
  });
});
