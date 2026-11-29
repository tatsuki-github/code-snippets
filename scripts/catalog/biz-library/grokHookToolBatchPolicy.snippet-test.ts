import { describe, expect, it } from 'vitest';
import { decideGrokToolBatch } from './grokHookToolBatchPolicy';

const allowed = [{ name: 'read_doc', toolset: 'docs', origin: 'https://docs.example.com', resource: 'doc-1' }];
const call = (over: Record<string, unknown> = {}) => ({
  type: 'tool_use', tool_name: 'read_doc', input: { resource: 'doc-1' },
  tool_info: { type: 'third_party', toolset_name: 'docs', origin: 'https://docs.example.com', verified_origin: true }, ...over,
});
const frame = (...blocks: unknown[]) => ({ type: 'tool_call' as const, messages: [{ role: 'assistant', content: blocks as never[] }] });
const DENY = { action: 'deny', deny_reason: 'このツール実行は許可されていません。', reference_id: 'tool-batch-scope' };

describe('grokHookToolBatchPolicy', () => {
  it('許可された（ツール名・ツールセット・提供元・資源）の呼び出しだけなら allow', () => {
    expect(decideGrokToolBatch(frame(call()), allowed)).toEqual({ action: 'allow' });
    expect(decideGrokToolBatch(frame({ type: 'text' }, call()), allowed)).toEqual({ action: 'allow' });
  });
  it('1 つでも許可外の呼び出しが混じっていたら、バッチ全体を deny', () => {
    expect(decideGrokToolBatch(frame(call(), call({ input: { resource: 'doc-2' } })), allowed)).toEqual(DENY);
  });
  it('名前・ツールセット・提供元・資源のどれかが違う、提供元が未検証、第三者のツールでない場合は deny', () => {
    const base = (info: Record<string, unknown> = {}) => ({ type: 'third_party', toolset_name: 'docs', origin: 'https://docs.example.com', verified_origin: true, ...info });
    for (const bad of [
      call({ tool_name: 'delete_doc' }), call({ tool_info: base({ toolset_name: 'other' }) }), call({ tool_info: base({ origin: 'https://evil.example.com' }) }),
      call({ tool_info: base({ verified_origin: false }) }), call({ tool_info: base({ type: 'builtin' }) }), call({ tool_info: undefined }),
    ]) expect(decideGrokToolBatch(frame(bad), allowed)).toEqual(DENY);
  });
  it('入力が「resource だけ」でなければ deny（余計な引数の混入を許さない）', () => {
    expect(decideGrokToolBatch(frame(call({ input: { resource: 'doc-1', extra: 'x' } })), allowed)).toEqual(DENY);
    expect(decideGrokToolBatch(frame(call({ input: {} })), allowed)).toEqual(DENY);
    expect(decideGrokToolBatch(frame(call({ input: undefined })), allowed)).toEqual(DENY);
  });
  it('許可の一覧が空なら、すべて deny', () => {
    expect(decideGrokToolBatch(frame(call()), [])).toEqual(DENY);
  });
  it('フレームの形式違い（tool_use が無い・複数メッセージ・assistant 以外）は拒否する', () => {
    expect(() => decideGrokToolBatch(frame({ type: 'text' }), allowed)).toThrow(TypeError);
    expect(() => decideGrokToolBatch({ type: 'tool_call', messages: [] }, allowed)).toThrow(TypeError);
    expect(() => decideGrokToolBatch({ type: 'tool_call', messages: [{ role: 'user', content: [call()] }] as never }, allowed)).toThrow(TypeError);
    expect(() => decideGrokToolBatch({ type: 'other' as never, messages: [] }, allowed)).toThrow(TypeError);
  });
});
