import { readFile } from 'node:fs/promises';
import { runValidatedAgentTools } from './lib/agentValidatedTools';

export async function run(s: { proposed: Record<string, unknown>; throwError?: boolean }) {
  let invoked = 0, result = '';
  const response = { id: 'mock', type: 'message' as const, role: 'assistant' as const, model: 'fixture',
    usage: { input_tokens: 1, output_tokens: 1 } };
  let turn = 0;
  await runValidatedAgentTools(async (messages) => {
    if (++turn === 1) return { ...response, stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'lookup', input: s.proposed }] };
    const content = messages.at(-1)?.content;
    if (Array.isArray(content) && content[0]?.type === 'tool_result') result = content[0].content;
    return { ...response, stop_reason: 'end_turn', content: [{ type: 'text', text: 'done' }] };
  }, {
    lookup: { description: 'Lookup', input_schema: { type: 'object', additionalProperties: false, properties: { id: { type: 'string' } }, required: ['id'] },
      run: (input) => { invoked++; if (s.throwError) throw new Error('secret fixture'); return { id: input.id }; } },
  }, [{ role: 'user', content: 'lookup' }]);
  if (result === 'Invalid tool input') throw new TypeError(result);
  return { invoked, result };
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
