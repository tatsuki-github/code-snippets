import { StravaClient } from './stravaClient';
import { authorizeLocally, createStravaTools, fileTokenStore } from './stravaMcp';
import { createMcpServer, serveStdio } from './mcpServerTemplate';

// 使い方:
//   1) https://www.strava.com/settings/api でアプリを作り、「Authorization Callback Domain」を 127.0.0.1 にする
//   2) 初回だけ:  STRAVA_CLIENT_ID=… STRAVA_CLIENT_SECRET=… npx tsx server.ts --auth   （表示された URL をブラウザで開く）
//   3) Claude Desktop の設定: { "mcpServers": { "strava": { "command": "npx", "args": ["tsx", "server.ts"], "env": { "STRAVA_CLIENT_ID": "…", "STRAVA_CLIENT_SECRET": "…" } } } }
const clientId = process.env.STRAVA_CLIENT_ID!;
const clientSecret = process.env.STRAVA_CLIENT_SECRET!;
const store = fileTokenStore(`${process.env.HOME}/.config/strava-mcp/tokens.json`);

if (process.argv.includes('--auth')) {
  await authorizeLocally({ clientId, clientSecret, scopes: ['read', 'activity:read_all'], store, onUrl: (u) => console.error('ブラウザで開いてください:', u) });
  console.error('保存しました。');
} else {
  const tokens = await store.load();
  if (!tokens) throw new Error('先に --auth で認可してください');
  const strava = new StravaClient({ clientId, clientSecret, tokens, onTokens: (t) => store.save(t) });
  const server = createMcpServer({ name: 'strava', version: '1.0.0' }, createStravaTools(strava /* , { allowWrite: true } */));
  console.error('strava MCP server started'); // ログは stderr（stdout は JSON-RPC 専用）
  await serveStdio(server);
}
