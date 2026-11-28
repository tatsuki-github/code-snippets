// server.ts — App Service（Linux・Node 22 LTS）の起動コマンド（appCommandLine）を `node dist/server.js` にする。
// 正常性チェックのパスは /healthz（Bicep / Terraform の healthCheckPath と合わせる）。
import { clientIp, createAppServer, installShutdownHandlers, originalProto } from './azureAppServiceServer';

const app = createAppServer({
  readiness: async () => {
    // 例: DB に軽いクエリ（SELECT 1）。重い処理は置かない（全インスタンスから 1 分ごとに呼ばれる）
  },
  shutdownTimeoutMs: 8_000,
  handler: async (req, res) => {
    const url = new URL(req.url ?? '/', `${originalProto(req)}://${req.headers.host ?? 'localhost'}`);
    if (req.method === 'GET' && url.pathname === '/api/hello') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ message: 'こんにちは', ip: clientIp(req) }));
      return;
    }
    res.writeHead(404, { 'content-type': 'application/problem+json' });
    res.end(JSON.stringify({ title: 'Not Found', status: 404 }));
  },
});

installShutdownHandlers(app);
await app.listen(); // App Service が渡す PORT（既定 8080）で待ち受け
