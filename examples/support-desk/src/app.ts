import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, queryObject, v } from './lib/validateInput';
import { createService, DeskError, type Actor } from './service';
import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };

export function buildApp(cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'support-desk', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(cfg.db, { now });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(200_000));
  app.use(rateLimit({ limit: 3000, windowMs: 60_000 }));
  app.use(async (c, next) => {
    if (!c.url.pathname.startsWith('/api/') || c.url.pathname === '/api/auth/login') return next();
    return auth.authenticate()(c, async () => {
      const u = c.state.user as { id: string; role: Role };
      c.state.actor = { userId: Number(u.id), role: u.role } satisfies Actor;
      return next();
    });
  });
  auth.register(app, '/api/auth');
  type H = (c: Ctx) => Response | Promise<Response>;
  const guard = (fn: H): H => async (c) => {
    try { return await fn(c); } catch (e) {
      if (e instanceof DeskError) throw new HttpError({ not_found: 404, forbidden: 403, invalid: 422, conflict: 409 }[e.code], e.message, e.code);
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const uuid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  const body = v.object({ body: v.string({ min: 1, max: 5000 }) });

  R.post('/api/users', async (c) => {
    if (actor(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    const b = parseOrThrow(v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'manager', 'agent'] as const) }), await readJson(c.req));
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });
  R.post('/api/tickets', async (c) => json({ ticket: svc.create(actor(c), parseOrThrow(v.object({ subject: v.string({ min: 1, max: 200 }), priority: v.enum(['urgent', 'high', 'normal', 'low'] as const), body: v.string({ min: 1, max: 5000 }) }), await readJson(c.req))) }, { status: 201 }));
  R.get('/api/tickets/at-risk', (c) => json({ tickets: svc.atRisk(actor(c), parseOrThrow(v.object({ withinMin: v.number({ int: true, min: 0, max: 100_000, coerce: true }).default(60) }), queryObject(c.url)).withinMin) }));
  R.get('/api/tickets/:id', (c) => json({ ticket: svc.get(actor(c), uuid(c)) }));
  R.post('/api/tickets/:id/reply', async (c) => json({ ticket: svc.reply(actor(c), uuid(c), parseOrThrow(v.object({ body: v.string({ min: 1, max: 5000 }), internal: v.boolean().optional(), awaitCustomer: v.boolean().optional() }), await readJson(c.req))) }));
  R.post('/api/tickets/:id/customer-reply', async (c) => json({ ticket: svc.customerReply(actor(c), uuid(c), parseOrThrow(body, await readJson(c.req)).body) }));
  R.post('/api/tickets/:id/resolve', (c) => json({ ticket: svc.resolve(actor(c), uuid(c)) }));
  R.post('/api/tickets/:id/reopen', (c) => json({ ticket: svc.reopen(actor(c), uuid(c)) }));
  R.post('/api/tickets/:id/reassign', async (c) => json({ ticket: svc.reassign(actor(c), uuid(c), parseOrThrow(v.object({ assignee: v.number({ int: true, min: 1 }) }), await readJson(c.req)).assignee) }));
  return { app, users, svc };
}
