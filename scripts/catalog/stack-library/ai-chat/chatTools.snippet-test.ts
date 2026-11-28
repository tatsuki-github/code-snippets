import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';
import { StructuredOutputError, ToolPermissionError, activeToolsFor, classifyInquiry, createSupportTools, runToolChat, toolsContextFor, type SupportBackend, type ToolUser } from './chatTools';

const usage = { inputTokens: { total: 5, noCache: 5, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 3, text: 3, reasoning: undefined } };
const toolCall = (toolName: string, input: unknown, id = 'call-1') => ({
  content: [{ type: 'tool-call' as const, toolCallId: id, toolName, input: JSON.stringify(input) }],
  finishReason: { unified: 'tool-calls' as const, raw: undefined }, usage, warnings: [],
});
const text = (t: string) => ({ content: [{ type: 'text' as const, text: t }], finishReason: { unified: 'stop' as const, raw: undefined }, usage, warnings: [] });

const backend = () => {
  const b = {
    searchArticles: vi.fn<SupportBackend['searchArticles']>(async ({ query }) => [{ id: 'a1', title: `${query} の手順`, snippet: 'x'.repeat(800) }]),
    createTicket: vi.fn<SupportBackend['createTicket']>(async () => ({ id: 'T-1' })),
  };
  return b;
};
const viewer: ToolUser = { userId: 'u1', tenantId: 'tenant-a', roles: ['viewer'] };
const editor: ToolUser = { userId: 'u2', tenantId: 'tenant-a', roles: ['editor'] };

describe('runToolChat', () => {
  it('ツールを呼び、テナントは context から渡し、結果を次のステップでモデルに返す', async () => {
    const model = new MockLanguageModelV4({ doGenerate: [toolCall('searchArticles', { query: 'VPN', tenantId: 'tenant-b' }), text('VPN の手順は a1 を参照。')] });
    const b = backend();
    const r = await runToolChat({ model, backend: b, user: viewer, instructions: 'sys', messages: [{ role: 'user', content: 'VPN の設定は？' }] });
    expect(r.text).toBe('VPN の手順は a1 を参照。');
    expect(r.toolCalls).toEqual(['searchArticles']);
    // モデルが入力に別テナントを書いても無視される（入力スキーマに tenantId がない）
    expect(b.searchArticles).toHaveBeenCalledWith({ tenantId: 'tenant-a', query: 'VPN', limit: 5 }, undefined);
    // 2 回目の呼び出しにツールの結果（抜粋は 500 文字に切る）が入る
    const toolMsg = model.doGenerateCalls[1]!.prompt.find((m) => m.role === 'tool');
    expect(JSON.stringify(toolMsg)).toContain('VPN の手順');
    expect(JSON.stringify(toolMsg)).not.toContain('x'.repeat(501));
  });

  it('権限のないツールはモデルに見せず、呼ばれても execute で拒否する', async () => {
    expect(activeToolsFor(viewer)).toEqual(['searchArticles']);
    expect(activeToolsFor(editor)).toEqual(['searchArticles', 'createTicket']);
    const model = new MockLanguageModelV4({ doGenerate: [toolCall('createTicket', { title: '障害', body: '止まった' }), text('権限がないため起票できません。')] });
    const b = backend();
    const r = await runToolChat({ model, backend: b, user: viewer, instructions: 'sys', messages: [{ role: 'user', content: '起票して' }] });
    expect(model.doGenerateCalls[0]!.tools?.map((t) => t.name)).toEqual(['searchArticles']);
    expect(b.createTicket).not.toHaveBeenCalled();
    expect(r.text).toBe('権限がないため起票できません。');
  });

  it('execute 自体も権限を確かめる（activeTools を付け忘れても書き込まない）', async () => {
    const b = backend();
    const tools = createSupportTools(b);
    const opts = { toolCallId: 'c1', messages: [], context: viewer };
    await expect(Promise.resolve(tools.createTicket.execute({ title: 't', body: 'b', priority: 'normal' }, opts))).rejects.toBeInstanceOf(ToolPermissionError);
    expect(b.createTicket).not.toHaveBeenCalled();
    await expect(Promise.resolve(tools.searchArticles.execute({ query: 'q', limit: 1 }, { ...opts, context: { ...viewer, roles: [] } }))).rejects.toThrow('権限がありません');
  });

  it('editor は起票でき、作成者とテナントはセッションの値になる', async () => {
    const model = new MockLanguageModelV4({ doGenerate: [toolCall('createTicket', { title: '障害', body: '止まった', priority: 'high' }), text('T-1 を起票しました。')] });
    const b = backend();
    const r = await runToolChat({ model, backend: b, user: editor, instructions: 'sys', messages: [{ role: 'user', content: '起票して' }] });
    expect(b.createTicket).toHaveBeenCalledWith({ title: '障害', body: '止まった', priority: 'high', tenantId: 'tenant-a', createdBy: 'u2' }, undefined);
    expect(r.text).toContain('T-1');
  });

  it('stopWhen（isStepCount）でツールの往復を上限で止める', async () => {
    let n = 0;
    const model = new MockLanguageModelV4({ doGenerate: async () => toolCall('searchArticles', { query: `q${++n}` }, `c${n}`) });
    const r = await runToolChat({ model, backend: backend(), user: viewer, instructions: 'sys', messages: [{ role: 'user', content: '調べ続けて' }], maxSteps: 3 });
    expect(model.doGenerateCalls).toHaveLength(3);
    expect(r.steps).toBe(3);
    expect(r.stoppedByLimit).toBe(true);
  });

  it('toolsContextFor は不正なロールを受け付けない', () => {
    expect(() => toolsContextFor({ userId: 'u', tenantId: 't', roles: ['root' as never] })).toThrow();
  });
});

describe('classifyInquiry（構造化出力）', () => {
  it('スキーマどおりの JSON を型付きで返す', async () => {
    const model = new MockLanguageModelV4({ doGenerate: [text('{"category":"bug","urgency":"high","summary":"ログインできない","needsHuman":true}')] });
    await expect(classifyInquiry(model, '朝からログインできません')).resolves.toEqual({ category: 'bug', urgency: 'high', summary: 'ログインできない', needsHuman: true });
    const call = model.doGenerateCalls[0]!;
    expect(call.responseFormat).toMatchObject({ type: 'json', name: 'inquiry' });
    expect(call.temperature).toBe(0);
  });

  it('スキーマに合わない出力は StructuredOutputError（生のテキストを保持）', async () => {
    const model = new MockLanguageModelV4({ doGenerate: [text('{"category":"unknown"}')] });
    const err = await classifyInquiry(model, '何か').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StructuredOutputError);
    expect((err as StructuredOutputError).rawText).toBe('{"category":"unknown"}');
  });

  it('空の入力はモデルを呼ばずに拒否し、長い入力は切ってから送る', async () => {
    const model = new MockLanguageModelV4({ doGenerate: [text('{"category":"other","urgency":"low","summary":"s","needsHuman":false}')] });
    await expect(classifyInquiry(model, '   ')).rejects.toBeInstanceOf(StructuredOutputError);
    expect(model.doGenerateCalls).toHaveLength(0);
    await classifyInquiry(model, 'あ'.repeat(10_000), { maxChars: 100 });
    expect(JSON.stringify(model.doGenerateCalls[0]!.prompt)).not.toContain('あ'.repeat(101));
  });
});
