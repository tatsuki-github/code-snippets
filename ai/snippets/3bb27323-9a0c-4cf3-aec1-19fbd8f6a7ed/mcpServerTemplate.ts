import { validateSchema, type Schema } from './structuredOutput';

/** 自作 MCP サーバー（stdio）の最小テンプレート。JSON-RPC 2.0 の initialize / ping / tools/list / tools/call を実装し、引数をスキーマで検証、ツールの例外は isError の結果として返す。外部 SDK 不要（本格運用や resources/prompts が必要なら公式 SDK を使う）。 */
export type McpTool = {
  name: string; description: string;
  inputSchema: Schema & { type: 'object' };
  /** 戻り値は文字列、またはそのまま JSON にして返すオブジェクト。 */
  run: (args: Record<string, unknown>) => Promise<unknown> | unknown;
};
export type JsonRpcRequest = { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: Record<string, unknown> };
export type JsonRpcResponse = { jsonrpc: '2.0'; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];
const rpcError = (id: JsonRpcResponse['id'], code: number, message: string): JsonRpcResponse => ({ jsonrpc: '2.0', id, error: { code, message } });

export function createMcpServer(info: { name: string; version: string }, tools: McpTool[], o: { maxResultChars?: number } = {}) {
  const byName = new Map(tools.map((t) => [t.name, t]));
  if (byName.size !== tools.length) throw new RangeError('duplicate tool names');
  const maxChars = o.maxResultChars ?? 100_000;

  /** 1 件のメッセージを処理する。通知（id なし）には null を返す（応答してはいけない）。 */
  async function handle(msg: unknown): Promise<JsonRpcResponse | null> {
    if (typeof msg !== 'object' || msg === null || Array.isArray(msg) || (msg as JsonRpcRequest).jsonrpc !== '2.0' || typeof (msg as JsonRpcRequest).method !== 'string') return rpcError(null, -32600, 'Invalid Request');
    const req = msg as JsonRpcRequest;
    const isNotification = !('id' in req) || req.id === undefined;
    const id = req.id ?? null;
    const ok = (result: unknown): JsonRpcResponse | null => (isNotification ? null : { jsonrpc: '2.0', id, result });
    switch (req.method) {
      case 'initialize': {
        const asked = String(req.params?.protocolVersion ?? '');
        return ok({ protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0], capabilities: { tools: {} }, serverInfo: info });
      }
      case 'ping': return ok({});
      case 'tools/list': return ok({ tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
      case 'tools/call': {
        const name = req.params?.name;
        const tool = typeof name === 'string' && byName.has(name) ? byName.get(name)! : undefined;
        if (!tool) return isNotification ? null : rpcError(id, -32602, `Unknown tool: ${String(name)}`);
        const args = req.params?.arguments ?? {};
        if (typeof args !== 'object' || args === null || Array.isArray(args)) return isNotification ? null : rpcError(id, -32602, 'arguments must be an object');
        const problems = validateSchema(args, tool.inputSchema);
        if (problems.length) return ok({ isError: true, content: [{ type: 'text', text: `引数が不正です:\n- ${problems.slice(0, 10).join('\n- ')}` }] });
        try {
          const out = await tool.run(args as Record<string, unknown>);
          const text = typeof out === 'string' ? out : JSON.stringify(out) ?? 'null';
          return ok({ content: [{ type: 'text', text: text.length > maxChars ? `${text.slice(0, maxChars)}\n…(truncated)` : text }] });
        } catch (e) {
          return ok({ isError: true, content: [{ type: 'text', text: `Tool error: ${(e as Error).message}` }] }); // 例外はモデルに返して自己修正させる（内部情報を含む文言は整形する）
        }
      }
      default:
        if (req.method.startsWith('notifications/')) return null; // initialized 等
        return isNotification ? null : rpcError(id, -32601, `Method not found: ${req.method}`);
    }
  }
  /** 1 行（1 メッセージ）の文字列を処理して、返す行（無ければ null）を作る。バッチ（配列）にも対応。 */
  async function handleLine(line: string): Promise<string | null> {
    let parsed: unknown;
    try { parsed = JSON.parse(line); } catch { return JSON.stringify(rpcError(null, -32700, 'Parse error')); }
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return JSON.stringify(rpcError(null, -32600, 'Invalid Request'));
      const rs = (await Promise.all(parsed.map(handle))).filter((r): r is JsonRpcResponse => r !== null);
      return rs.length ? JSON.stringify(rs) : null;
    }
    const r = await handle(parsed);
    return r ? JSON.stringify(r) : null;
  }
  return { handle, handleLine };
}

/**
 * 標準入出力で待ち受ける（Claude Desktop／Claude Code の stdio 接続用）。Node.js 専用。
 * 重要: stdout はプロトコル専用。ログは console.error（stderr）へ。console.log を使うと接続が壊れる。
 */
export async function serveStdio(server: ReturnType<typeof createMcpServer>, io: { input: AsyncIterable<string | Uint8Array>; write: (s: string) => void } = { input: process.stdin, write: (s) => void process.stdout.write(s) }): Promise<void> {
  const decoder = new TextDecoder();
  let buf = '';
  const pending = new Set<Promise<void>>();
  const run = async (line: string) => {
    const out = await server.handleLine(line);
    if (out) io.write(`${out}\n`);
  };
  for await (const chunk of io.input) {
    buf += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) { const p = run(line).finally(() => pending.delete(p)); pending.add(p); }
    }
  }
  if (buf.trim()) await run(buf.trim());
  await Promise.all(pending);
}
