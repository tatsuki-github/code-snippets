import { runToolLoop, type Send, type ToolMap } from './toolLoop';
import { validateSchema, type Schema } from './structuredOutput';
import type { Message } from './claudeClient';

export function runValidatedAgentTools(
  send: Send, tools: ToolMap, messages: Message[],
) {
  const guarded: ToolMap = Object.fromEntries(Object.entries(tools).map(([name, tool]) => {
    const schema = tool.input_schema as Schema;
    if (schema.type !== 'object' || schema.additionalProperties !== false) throw new TypeError('Tool schema must explicitly restrict properties');
    return [name, { ...tool, validateInput: (input: unknown) =>
      validateSchema(input, schema).length === 0 && (tool.validateInput?.(input) ?? true) }];
  }));
  return runToolLoop(send, guarded, messages, { maxTurns: 4, maxResultChars: 4000, rejectRepeatedToolIds: true, revealToolErrors: false });
}
