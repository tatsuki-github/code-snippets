import { createAuth, createMemoryUserStore } from './authApi';
import { createApp, json } from './httpApp';

const auth = createAuth({ users: createMemoryUserStore(), jwtSecret: process.env.JWT_SECRET ?? 'change-me-to-a-random-string-of-32-bytes-or-more', issuer: 'my-app' });

const app = createApp();
auth.register(app); // POST /auth/register, POST /auth/login, GET /auth/me
app.use(async (c, next) => (c.url.pathname.startsWith('/auth/me') || c.url.pathname.startsWith('/admin') ? auth.authenticate()(c, next) : next()));
app.use(async (c, next) => (c.url.pathname.startsWith('/admin') ? auth.requireRole('admin')(c, next) : next()));
app.get('/admin/stats', () => json({ users: 1 }));
console.log(typeof app.fetch);
