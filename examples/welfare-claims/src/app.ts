import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { parseOrThrow, v } from './lib/validateInput';
void parseOrThrow; void v;
import { createService, AppError, type Actor } from './service';

import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; piiKey: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };

export function buildApp(cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'welfare-claims', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(cfg.db, { now, piiKey: cfg.piiKey });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(200_000));
  app.use(rateLimit({ limit: 6000, windowMs: 60_000 }));
  app.use(async (c, next) => {
    if (c.url.pathname === '/api/auth/login') return next();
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
      if (e instanceof AppError) throw new HttpError({ not_found: 404, forbidden: 403, invalid: 422, conflict: 409 }[e.code], e.message, e.code, e.details);
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)), put: (p: string, f: H) => app.put(p, guard(f)), delete: (p: string, f: H) => app.delete(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const uuid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };

  const q = (c: Ctx, k: string) => c.url.searchParams.get(k) ?? undefined;
  const num = (c: Ctx, k = 'id') => { const n = Number(c.params[k]); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  void q; void num; void uuid;

  const ym = (c: Ctx) => { const m = c.params.ym ?? ''; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new HttpError(422, 'ym は YYYY-MM で指定してください', 'invalid'); return m; };
  const date = v.date();
  R.put('/api/settings/unit-price', async (c) => json(svc.setUnitPrice(actor(c), parseOrThrow(v.object({ unitPrice: v.number({ min: 1, max: 100 }) }), await readJson(c.req)).unitPrice)));
  R.post('/api/service-codes', async (c) => json(svc.addCode(actor(c), parseOrThrow(v.object({ code: v.string({ min: 1, max: 20, pattern: /^[A-Za-z0-9_-]+$/ }), name: v.string({ min: 1, max: 60 }), units: v.number({ int: true, min: 1, max: 100_000 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/clients', async (c) => json(svc.addClient(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 60 }), recipientNo: v.string({ min: 1, max: 30 }), category: v.enum(['welfare', 'lowIncome', 'general1', 'general2'] as const), grantedDays: v.number({ int: true, min: 1, max: 31 }) }), await readJson(c.req))), { status: 201 }));
  R.get('/api/clients/:id', (c) => json(svc.getClient(actor(c), num(c), q(c, 'reveal') === '1')));
  R.put('/api/clients/:id/records', async (c) => json(svc.record(actor(c), num(c), parseOrThrow(v.object({ date, code: v.string({ min: 1, max: 20 }) }), await readJson(c.req)))));
  R.put('/api/clients/:id/other-copays', async (c) => json(svc.reportOtherCopay(actor(c), num(c), parseOrThrow(v.object({ ym: v.string({ pattern: /^\d{4}-(0[1-9]|1[0-2])$/ }), office: v.string({ min: 1, max: 60 }), copay: v.number({ int: true, min: 0, max: 1_000_000 }) }), await readJson(c.req)))));
  R.get('/api/claims/:ym', (c) => json(svc.claim(ym(c))));
  R.get('/api/claims/:ym/csv', (c) => new Response(svc.claimCsv(actor(c), ym(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  R.post('/api/claims/:ym/close', (c) => json(svc.closeClaim(actor(c), ym(c)), { status: 201 }));

  return { app, users, svc };
}
