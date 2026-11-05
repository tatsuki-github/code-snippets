import { createApp, json } from './httpApp';
import { serveStatic } from './staticFiles';

const app = createApp();
app.use(serveStatic('dist/public')); // /api/ と /healthz 以外を配信。未知の画面パスは index.html へ
app.get('/healthz', () => json({ status: 'ok' }));
app.get('/api/hello', () => json({ hello: 'world' }));

console.log((await app.fetch(new Request('http://localhost/some/page'))).status); // フロントのルーティングへ
