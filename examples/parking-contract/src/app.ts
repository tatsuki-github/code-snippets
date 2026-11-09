import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, queryObject, v } from './lib/validateInput';
import { createService, ParkError, type Actor } from './service';
import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };
const month = () => v.string({ pattern: /^\d{4}-(0[1-9]|1[0-2])$/ });

export function buildApp(cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'parking-contract', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(cfg.db, { now });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(100_000));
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
      if (e instanceof ParkError) throw new HttpError({ not_found: 404, forbidden: 403, invalid: 422, conflict: 409 }[e.code], e.message, e.code, e.details);
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const uuid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  const int = (c: Ctx) => { const n = Number(c.params.id); if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };

  R.post('/api/users', async (c) => {
    if (actor(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    const b = parseOrThrow(v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'staff'] as const) }), await readJson(c.req));
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });
  R.post('/api/contracts', async (c) => json({ contract: svc.apply(actor(c), parseOrThrow(v.object({ spaceId: v.number({ int: true, min: 1 }), customerName: v.string({ max: 100 }), startOn: v.date() }), await readJson(c.req))) }, { status: 201 }));
  R.get('/api/contracts/:id', (c) => json(svc.get(actor(c), uuid(c))));
  R.post('/api/contracts/:id/activate', (c) => json(svc.activate(actor(c), uuid(c))));
  R.post('/api/contracts/:id/withdraw', (c) => json({ contract: svc.withdraw(actor(c), uuid(c)) }));
  R.post('/api/contracts/:id/cancel', async (c) => json(svc.cancel(actor(c), uuid(c), parseOrThrow(v.object({ endOn: v.date() }), await readJson(c.req)).endOn)));
  R.post('/api/contracts/:id/revoke-cancel', (c) => json(svc.revokeCancel(actor(c), uuid(c))));
  R.post('/api/charges/:id/paid', (c) => json(svc.markPaid(actor(c), int(c))));
  R.post('/api/billing/runs', async (c) => json(svc.runBilling(actor(c), parseOrThrow(v.object({ month: month() }), await readJson(c.req)).month)));
  R.post('/api/jobs/close-ended', (c) => json(svc.closeEnded(actor(c))));
  R.get('/api/lots/:id/spaces', (c) => json({ spaces: svc.spaces(actor(c), int(c), parseOrThrow(v.object({ on: v.date() }), queryObject(c.url)).on) }));
  R.post('/api/remittances', async (c) => {
    const b = parseOrThrow(v.object({ companyId: v.number({ int: true, min: 1 }), month: month() }), await readJson(c.req));
    return json({ remittance: svc.remit(actor(c), b.companyId, b.month) }, { status: 201 });
  });
  R.get('/api/remittances/:id/statement.csv', (c) => new Response(svc.remittanceCsv(actor(c), int(c)), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="statement.csv"' } }));
  return { app, users, svc };
}
