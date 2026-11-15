import { createServer } from 'node:http';
import { attachWebSocket } from './wsServer';

const server = createServer((_req, res) => res.end('ok'));
const wss = attachWebSocket(server, {
  path: '/ws',
  allowedOrigins: ['https://app.example.com'], // ブラウザから使うなら必ず指定する（他のサイトのページからの接続を拒否）
  maxPayload: 64 * 1024,
  heartbeatMs: 30_000, // ping に応えない接続は閉じる
  verifyClient: (req) => new URL(req.url!, 'http://x').searchParams.get('token') === process.env.WS_TOKEN, // 認可（false なら 401）
});
wss.onConnection((ws) => {
  ws.send('welcome');
  ws.on('message', (m) => {
    if (m.type === 'text') wss.broadcast(`echo: ${m.data}`, (c) => c !== ws); // 他の接続へ
  });
  ws.on('close', (code) => console.log('closed', code));
});
server.listen(8080);
process.on('SIGINT', () => { wss.close(); server.close(); });
