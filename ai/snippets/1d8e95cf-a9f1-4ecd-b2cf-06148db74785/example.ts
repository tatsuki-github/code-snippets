import { createApp, json } from './httpApp';
import { accessLog, bearerAuth, cors, onPath, rateLimit, requestId, securityHeaders } from './middleware';

const app = createApp();
app
  .use(requestId())
  .use(accessLog())
  .use(securityHeaders({ hsts: true }))
  .use(cors({ origins: ['https://app.example.com'], credentials: true }))
  .use(rateLimit({ limit: 100, windowMs: 60_000 }));

app.get('/public', () => json({ ok: true }));

const secured = createApp();
secured.use(bearerAuth(async (token) => (token === 'secret' ? { id: 'u1' } : null)));
secured.get('/me', (c) => json(c.state.user));
console.log((await secured.fetch(new Request('http://x/me', { headers: { authorization: 'Bearer secret' } }))).status);

// 未認証の入口だけ厳しく制限する(onPath に渡す rateLimit は 1 回だけ作る)
app.use(onPath('/api/shared', rateLimit({ limit: 30, windowMs: 60_000 })));
