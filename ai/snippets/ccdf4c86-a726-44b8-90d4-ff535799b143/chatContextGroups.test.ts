import { describe, expect, it } from 'vitest';
import { composeBudgetedChat } from './chatContextGroups';

type G = Parameters<typeof composeBudgetedChat>[0][number];
const turn = (cost: number, text: string): G => ({ cost, parts: [{ role: 'user', text: `${text}?` }, { role: 'assistant', text: `${text}!` }] });
const toolTurn = (cost: number, id: string): G => ({ cost, parts: [{ role: 'user', text: 'q' }, { role: 'tool-call', id, text: '{}' }, { role: 'tool-result', id, text: 'ok' }, { role: 'assistant', text: 'a' }] });
const fixed = { systemTokens: 100, latestUserTokens: 50, outputTokens: 350 }; // 予約 500

describe('composeBudgetedChat（予算内で、新しい履歴を優先して残す）', () => {
  it('予算に入るだけ新しい履歴のグループを残し、古いものから落とす（予約 500 + 残り 1,000）', () => {
    const history = [turn(400, 'a'), turn(400, 'b'), turn(400, 'c')];
    const r = composeBudgetedChat(history, fixed, 1500);
    expect(r.droppedGroups).toBe(1); // 500 + 400 + 400 = 1,300、さらに 400 を足すと 1,700 > 1,500
    expect(r.tokens).toBe(1300);
    expect(r.parts.map((p) => p.text)).toEqual(['b?', 'b!', 'c?', 'c!']);
  });
  it('全部入るなら何も落とさない。ちょうど収まる（<= limit）場合も残す', () => {
    const history = [turn(250, 'a'), turn(250, 'b')];
    expect(composeBudgetedChat(history, fixed, 1000)).toMatchObject({ droppedGroups: 0, tokens: 1000 });
    expect(composeBudgetedChat(history, fixed, 999)).toMatchObject({ droppedGroups: 1, tokens: 750 });
  });
  it('グループの途中は切らない（ツール呼び出しと結果の組が分かれない）', () => {
    const history = [toolTurn(300, 't1'), turn(100, 'x')];
    const r = composeBudgetedChat(history, fixed, 700); // 500 + 100 = 600、あと 100 しか余らず 300 は入らない
    expect(r.droppedGroups).toBe(1);
    expect(r.parts.every((p) => p.role !== 'tool-call' && p.role !== 'tool-result')).toBe(true);
  });
  it('古いグループが大きすぎて入らなければ、それより古いものも残さない（飛び石にしない）', () => {
    const history = [turn(10, 'old'), turn(900, 'big'), turn(100, 'new')];
    const r = composeBudgetedChat(history, fixed, 1000);
    expect(r.parts.map((p) => p.text)).toEqual(['new?', 'new!']);
    expect(r.droppedGroups).toBe(2);
  });
  it('履歴が空でも動く。固定分だけで予算を超えたら RangeError', () => {
    expect(composeBudgetedChat([], fixed, 500)).toEqual({ parts: [], tokens: 500, droppedGroups: 0 });
    expect(() => composeBudgetedChat([], fixed, 499)).toThrow(RangeError);
  });
  it('ツール呼び出しの対応が壊れたグループ（結果だけ・呼び出しだけ・id の重複・id なし）は TypeError', () => {
    const bad = (parts: G['parts']) => () => composeBudgetedChat([{ cost: 1, parts }], fixed, 1000);
    expect(bad([{ role: 'tool-result', id: 'x', text: '' }])).toThrow(TypeError);
    expect(bad([{ role: 'tool-call', id: 'x', text: '' }])).toThrow(TypeError);
    expect(bad([{ role: 'tool-call', id: 'x', text: '' }, { role: 'tool-call', id: 'x', text: '' }])).toThrow(TypeError);
    expect(bad([{ role: 'tool-call', text: '' }])).toThrow(TypeError);
    expect(bad([{ role: 'system' as never, text: '' }])).toThrow(TypeError);
    expect(() => composeBudgetedChat([{ cost: 1, parts: [] }], fixed, 1000)).toThrow(TypeError);
  });
  it('不正な予算・コストは TypeError', () => {
    expect(() => composeBudgetedChat([], fixed, -1)).toThrow(TypeError);
    expect(() => composeBudgetedChat([], { ...fixed, systemTokens: 1.5 }, 1000)).toThrow(TypeError);
    expect(() => composeBudgetedChat([{ cost: -1, parts: [{ role: 'user', text: 'x' }] }], fixed, 1000)).toThrow(TypeError);
  });
});
