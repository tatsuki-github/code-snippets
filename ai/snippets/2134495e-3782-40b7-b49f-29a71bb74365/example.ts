import { createApp, json } from './httpApp';
import { serve, shutdownOnSignal } from './nodeServer';

const app = createApp();
app.get('/healthz', () => json({ status: 'ok' })); // コンテナの HEALTHCHECK / ロードバランサー用

const { port, close } = await serve(app, { port: Number(process.env.PORT ?? 3000), trustProxy: true });
shutdownOnSignal(close);
console.log(`listening on ${port}`);
