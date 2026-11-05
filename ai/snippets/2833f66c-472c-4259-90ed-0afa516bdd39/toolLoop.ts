import type { ClaudeResponse, ContentBlock, Message, ToolDefinition, ToolResultBlock, ToolUseBlock } from './claudeClient';

/** ツール利用（function calling）のエージェントループ: モデルの tool_use 要求を実行して結果を返し、最終回答が出るまで繰り返す。 */
export type Tool = { description: string; input_schema: Record<string, unknown>; run: (input: Record<string, unknown>) => Promise<unknown> | unknown };
export type ToolMap = Record<string, Tool>;
export type Send = (messages: Message[], tools: ToolDefinition[]) => Promise<ClaudeResponse>;

export class MaxTurnsError extends Error {
  constructor(public readonly turns: number) {
    super(`tool loop exceeded ${turns} turns`);
    this.name = 'MaxTurnsError';
  }
}
export type LoopResult = { response: ClaudeResponse; messages: Message[]; turns: number };

const stringify = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v) ?? 'null');
async function execute(block: ToolUseBlock, tools: ToolMap, maxResultChars: number): Promise<ToolResultBlock> {
  const tool = Object.hasOwn(tools, block.name) ? tools[block.name] : undefined;
  if (!tool) return { type: 'tool_result', tool_use_id: block.id, content: `Unknown tool: ${block.name}`, is_error: true };
  try {
    const out = stringify(await tool.run(block.input ?? {}));
    return { type: 'tool_result', tool_use_id: block.id, content: out.length > maxResultChars ? out.slice(0, maxResultChars) + '\n…(truncated)' : out };
  } catch (e) {
    // 例外はモデルへエラーとして返し、自己修正の機会を与える（内部情報を含む例外文は必要に応じて整形する）
    return { type: 'tool_result', tool_use_id: block.id, content: `Tool error: ${(e as Error).message}`, is_error: true };
  }
}

/**
 * send は callClaude を包んだ関数（model/max_tokens/system を束ねる）。ツールは並列実行する。
 * 副作用のあるツール（送信・削除・課金）は run の中で権限確認・上限確認を行うこと。maxTurns で無限ループを防ぐ。
 */
export async function runToolLoop(send: Send, tools: ToolMap, initial: Message[], o: { maxTurns?: number; maxResultChars?: number } = {}): Promise<LoopResult> {
  const defs: ToolDefinition[] = Object.entries(tools).map(([name, t]) => ({ name, description: t.description, input_schema: t.input_schema }));
  const messages: Message[] = [...initial];
  const maxTurns = o.maxTurns ?? 8;
  for (let turn = 1; turn <= maxTurns; turn++) {
    const response = await send(messages, defs);
    const uses = response.content.filter((b): b is ToolUseBlock => b.type === 'tool_use');
    if (response.stop_reason !== 'tool_use' || uses.length === 0) return { response, messages: [...messages, { role: 'assistant', content: response.content }], turns: turn };
    const results = await Promise.all(uses.map((u) => execute(u, tools, o.maxResultChars ?? 20_000)));
    messages.push({ role: 'assistant', content: response.content as ContentBlock[] }, { role: 'user', content: results });
  }
  throw new MaxTurnsError(maxTurns);
}
