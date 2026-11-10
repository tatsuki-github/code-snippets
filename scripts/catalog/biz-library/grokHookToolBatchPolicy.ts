type Frame = { type: 'tool_call'; messages: { role: string; content: { type: string; tool_name?: string;
  input?: Record<string, unknown>; tool_info?: { type: string; toolset_name?: string; origin?: string; verified_origin?: boolean } }[] }[] };

export function decideGrokToolBatch(frame: Frame, allowed: { name: string; toolset: string; origin: string; resource: string }[]) {
  const [message] = frame.messages;
  if (frame.type !== 'tool_call' || frame.messages.length !== 1 || message?.role !== 'assistant' ||
      !Array.isArray(message.content)) throw new TypeError('Invalid tool call frame');
  const calls = message.content.filter((block) => block.type === 'tool_use');
  if (!calls.length) throw new TypeError('Invalid tool call frame');
  for (const call of calls) {
    const { input, tool_info: info } = call;
    const matches = input && Object.keys(input).length === 1 && Object.hasOwn(input, 'resource') &&
      info?.type === 'third_party' && info.verified_origin === true && allowed.some((rule) =>
        call.tool_name === rule.name && info.toolset_name === rule.toolset &&
        info.origin === rule.origin && input.resource === rule.resource);
    if (!matches) return { action: 'deny', deny_reason: 'このツール実行は許可されていません。', reference_id: 'tool-batch-scope' };
  }
  return { action: 'allow' };
}
