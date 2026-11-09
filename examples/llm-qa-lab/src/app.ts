import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { parseOrThrow, v } from './lib/validateInput';
void parseOrThrow; void v;
import { createService, AppError, type Actor } from './service';

import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };

export function buildApp(cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'llm-qa-lab', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(cfg.db, { now });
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

  const uid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  const check = v.discriminated('type', {
    contains: v.object({ type: v.enum(['contains']), value: v.string({ max: 500 }) }), notContains: v.object({ type: v.enum(['notContains']), value: v.string({ max: 500 }) }),
    regex: v.object({ type: v.enum(['regex']), pattern: v.string({ max: 200 }), flags: v.string({ pattern: /^[gimsuy]{0,6}$/ }).optional() }),
    maxLength: v.object({ type: v.enum(['maxLength']), value: v.number({ int: true, min: 1, max: 1_000_000 }) }), jsonKeys: v.object({ type: v.enum(['jsonKeys']), keys: v.array(v.string({ max: 60 }), { min: 1, max: 50 }) }), noPii: v.object({ type: v.enum(['noPii']) }),
  });
  R.post('/api/suites', async (c) => json(svc.createSuite(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }), minLower: v.number({ min: 0, max: 1 }).optional(), alpha: v.number({ min: 0.001, max: 0.5 }).optional(), cases: v.array(v.object({ id: v.string({ pattern: /^[A-Za-z0-9_-]{1,40}$/ }), prompt: v.string({ max: 20000 }), checks: v.array(check, { min: 1, max: 20 }) }), { min: 1, max: 2000 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/suites/:id/runs', async (c) => json(svc.record(actor(c), uid(c), parseOrThrow(v.object({ label: v.string({ min: 1, max: 80 }), samples: v.array(v.object({ caseId: v.string({ max: 40 }), outputs: v.array(v.string({ max: 200_000 }), { max: 50 }) }), { max: 2000 }) }), await readJson(c.req))), { status: 201 }));
  R.get('/api/runs/:id', (c) => json(svc.report(uid(c))));
  R.get('/api/runs/:id/report.csv', (c) => new Response(svc.reportCsv(uid(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  R.post('/api/runs/:id/baseline', (c) => json(svc.setBaseline(actor(c), uid(c))));
  R.get('/api/runs/:id/gate', (c) => json(svc.gate(uid(c))));
  return { app, users, svc };
}
