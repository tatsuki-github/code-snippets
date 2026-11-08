import { createMcpServer, serveStdio } from './mcpServerTemplate';

const server = createMcpServer({ name: 'order-lookup', version: '1.0.0' }, [
  {
    name: 'get_order',
    description: '注文番号から注文の状態を返す（読み取り専用）',
    inputSchema: { type: 'object', required: ['orderId'], properties: { orderId: { type: 'string', pattern: '^[A-Z0-9-]{4,20}$' } } },
    run: async ({ orderId }) => ({ orderId, status: 'shipped', shippedAt: '2026-11-05' }), // 実際は DB／API を呼ぶ
  },
]);

// Claude Desktop の設定例: { "mcpServers": { "orders": { "command": "npx", "args": ["tsx", "server.ts"] } } }
console.error('order-lookup MCP server started'); // ログは stderr
await serveStdio(server);
