import { describe, expect, it, vi } from 'vitest';
import { runValidatedAgentTools } from './agentValidatedTools';

const schema = { type: 'object', additionalProperties: false, properties: { id: { type: 'string' } }, required: ['id'] };
const use = (id: string, input: unknown, name = 'lookup') => ({ id: 'm', type: 'message' as const, role: 'assistant' as const, model: 'x', stop_reason: 'tool_use' as const, content: [{ type: 'tool_use' as const, id, name, input }] });
const done = { id: 'm', type: 'message' as const, role: 'assistant' as const, model: 'x', stop_reason: 'end_turn' as const, content: [{ type: 'text' as const, text: '完了' }] };
const script = (...responses: unknown[]) => { const calls: unknown[][] = []; let i = 0; const send = async (messages: unknown[]) => { calls.push(JSON.parse(JSON.stringify(messages))); return responses[Math.min(i++, responses.length - 1)] as never; }; return { send, calls }; };
const lastResult = (calls: unknown[][]) => { const m = calls.at(-1)!.at(-1) as { content: { content: string; is_error?: boolean }[] }; return m.content[0]!; };

describe('agentValidatedTools', () => {
  it('入力がスキーマに合うときだけツールを実行し、結果をモデルに返して最終回答まで進める', async () => {
    const run = vi.fn(async (i: Record<string, unknown>) => ({ found: i.id }));
    const s = script(use('t1', { id: 'a' }), done);
    const r = await runValidatedAgentTools(s.send as never, { lookup: { description: 'd', input_schema: schema, run } }, [{ role: 'user', content: '調べて' }]);
    expect(run).toHaveBeenCalledWith({ id: 'a' });
    expect(lastResult(s.calls)).toMatchObject({ content: '{"found":"a"}' });
    expect(r.turns).toBe(2);
  });
  it('スキーマに合わない入力（型違い・余計な項目・必須の欠落）は、実行せずにエラーとして返す', async () => {
    for (const input of [{ id: 5 }, { id: 'a', extra: 1 }, {}]) {
      const run = vi.fn(async () => 'x');
      const s = script(use('t1', input), done);
      await runValidatedAgentTools(s.send as never, { lookup: { description: 'd', input_schema: schema, run } }, []);
      expect(run, JSON.stringify(input)).not.toHaveBeenCalled();
      expect(lastResult(s.calls)).toMatchObject({ content: 'Invalid tool input', is_error: true });
    }
  });
  it('ツール自身の追加検査（validateInput）も満たす必要がある', async () => {
    const run = vi.fn(async () => 'x');
    const s = script(use('t1', { id: 'blocked' }), done);
    await runValidatedAgentTools(s.send as never, { lookup: { description: 'd', input_schema: schema, validateInput: (i) => (i as { id: string }).id !== 'blocked', run } }, []);
    expect(run).not.toHaveBeenCalled();
  });
  it('ツールの内部エラーの詳細はモデルに返さない。未登録のツール名はエラー', async () => {
    const s = script(use('t1', { id: 'a' }), done);
    await runValidatedAgentTools(s.send as never, { lookup: { description: 'd', input_schema: schema, run: () => { throw new Error('db password=secret'); } } }, []);
    expect(lastResult(s.calls)).toMatchObject({ content: 'Tool execution failed', is_error: true });
    const u = script(use('t1', {}, 'missing'), done);
    await runValidatedAgentTools(u.send as never, { lookup: { description: 'd', input_schema: schema, run: () => 1 } }, []);
    expect(lastResult(u.calls).content).toContain('Unknown tool');
  });
  it('同じ呼び出し ID の再利用は拒否する。4 往復を超えても続くなら打ち切る', async () => {
    const tools = { lookup: { description: 'd', input_schema: schema, run: () => 1 } };
    await expect(runValidatedAgentTools(script(use('t1', { id: 'a' }), use('t1', { id: 'a' }), done).send as never, tools, [])).rejects.toThrow('repeated tool call ID');
    let n = 0;
    const endless = async () => use('id' + n++, { id: 'a' });
    await expect(runValidatedAgentTools(endless as never, tools, [])).rejects.toThrow('exceeded 4 turns');
  });
  it('スキーマが追加の項目を明示的に禁止していないツールは、登録の時点で拒否する', () => {
    expect(() => runValidatedAgentTools(script(done).send as never, { lookup: { description: 'd', input_schema: { type: 'object', properties: {} }, run: () => 1 } }, [])).toThrow('explicitly restrict');
    expect(() => runValidatedAgentTools(script(done).send as never, { lookup: { description: 'd', input_schema: { type: 'string' }, run: () => 1 } }, [])).toThrow(TypeError);
  });
});
