import { describe, expect, it } from 'vitest';
import { decideGrokPrompt } from './grokHookPromptPolicy';

const frame = (...blocks: Record<string, unknown>[]) => ({ type: 'prompt' as const, messages: [{ role: 'user', content: blocks as never[] }] });
const MARK = 'SECRET-MARK';
const deny = (id: string) => expect.objectContaining({ action: 'deny', reference_id: id });

describe('grokHookPromptPolicy', () => {
  it('標識も超過もなければ allow', () => {
    expect(decideGrokPrompt(frame({ type: 'text', text: 'こんにちは' }), MARK, 100)).toEqual({ action: 'allow' });
  });
  it('標識（機密の目印）を含む入力は、テキスト・ツール入力・ツール結果のどこにあっても deny', () => {
    expect(decideGrokPrompt(frame({ type: 'text', text: 'a ' + MARK }), MARK, 100)).toEqual(deny('prompt-marker'));
    expect(decideGrokPrompt(frame({ type: 'tool_use', input: { q: MARK } }), MARK, 100)).toEqual(deny('prompt-marker'));
    expect(decideGrokPrompt(frame({ type: 'tool_result', content: [{ nested: MARK }] }), MARK, 100)).toEqual(deny('prompt-marker'));
  });
  it('検査できる大きさ（全ブロックの合計文字数）を超えたら deny。ちょうどは通す', () => {
    expect(decideGrokPrompt(frame({ type: 'text', text: 'abcde' }), MARK, 5)).toEqual({ action: 'allow' });
    expect(decideGrokPrompt(frame({ type: 'text', text: 'abcdef' }), MARK, 5)).toEqual(deny('prompt-size'));
    expect(decideGrokPrompt(frame({ type: 'text', text: 'abc' }, { type: 'text', text: 'def' }), MARK, 5)).toEqual(deny('prompt-size'));
  });
  it('大きさの超過は、標識の検出より先に判定する（巨大な入力を走査しない）', () => {
    expect(decideGrokPrompt(frame({ type: 'text', text: MARK + 'x'.repeat(100) }), MARK, 10)).toEqual(deny('prompt-size'));
  });
  it('未対応のブロック（画像など）は、中身を検査できないので deny', () => {
    expect(decideGrokPrompt(frame({ type: 'image', text: 'x' }), MARK, 100)).toEqual(deny('prompt-block-type'));
  });
  it('本文が無い（null・未指定）ブロックは検査対象の文字数に含めない', () => {
    expect(decideGrokPrompt(frame({ type: 'text', text: null }, { type: 'attachment' }), MARK, 100)).toEqual({ action: 'allow' });
  });
  it('形式違いのフレーム・不正な方針は拒否する', () => {
    expect(() => decideGrokPrompt({ type: 'tool_call' as never, messages: [] }, MARK, 10)).toThrow(TypeError);
    expect(() => decideGrokPrompt(frame(), '', 10)).toThrow(TypeError);
    expect(() => decideGrokPrompt(frame(), MARK, 0)).toThrow(TypeError);
    expect(() => decideGrokPrompt({ type: 'prompt', messages: [{ role: 'user', content: 'x' as never }] }, MARK, 10)).toThrow('Invalid prompt blocks');
  });
});
