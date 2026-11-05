import { callClaude, textOf, type Message, type ToolDefinition } from './claudeClient';
import { runToolLoop, type ToolMap } from './toolLoop';

const tools: ToolMap = {
  get_order_status: {
    description: '注文番号から配送状況を返す',
    input_schema: { type: 'object', properties: { orderId: { type: 'string' } }, required: ['orderId'] },
    run: async (input) => ({ orderId: input.orderId, status: 'shipped' }), // 実際は DB を検索（呼び出しユーザーの認可確認も行う）
  },
};
const send = (messages: Message[], defs: ToolDefinition[]) =>
  callClaude({ model: 'claude-sonnet-5-5', max_tokens: 1024, messages, tools: defs }, { apiKey: process.env.ANTHROPIC_API_KEY ?? '' });

const { response } = await runToolLoop(send, tools, [{ role: 'user', content: '注文 A-100 はどうなってる？' }], { maxTurns: 5 });
console.log(textOf(response));
