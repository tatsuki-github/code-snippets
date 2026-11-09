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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'vuln-tracker', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const fid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  const asOfOf = (c: Ctx) => { const x = c.url.searchParams.get('asOf') ?? undefined; if (x && !/^\d{4}-\d{2}-\d{2}$/.test(x)) throw new HttpError(422, 'asOf は YYYY-MM-DD で指定してください', 'invalid'); return x; };
  R.post('/api/assets', async (c) => json(svc.addAsset(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }), owner: v.string({ min: 1, max: 80 }), criticality: v.number({ int: true, min: 1, max: 3 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/assets/:id/scans', async (c) => json(svc.importScan(actor(c), Number(c.params.id), parseOrThrow(v.object({ fullScan: v.boolean().optional(), items: v.array(v.object({ cve: v.string({ max: 30 }), title: v.string({ max: 200 }), vector: v.string({ max: 100 }), foundOn: v.date().optional() }), { max: 2000 }) }), await readJson(c.req)))));
  R.get('/api/findings', (c) => json(svc.list({ asOf: asOfOf(c) })));
  R.get('/api/findings.csv', (c) => new Response(svc.listCsv(asOfOf(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  R.get('/api/dashboard', (c) => json(svc.dashboard(asOfOf(c))));
  R.post('/api/findings/:id/start', (c) => json(svc.start(actor(c), fid(c))));
  R.post('/api/findings/:id/fix', (c) => json(svc.fix(actor(c), fid(c))));
  R.post('/api/findings/:id/dismiss', async (c) => json(svc.dismiss(actor(c), fid(c), parseOrThrow(v.object({ note: v.string({ min: 1, max: 300 }) }), await readJson(c.req)).note)));
  R.post('/api/findings/:id/accept', async (c) => json(svc.accept(actor(c), fid(c), parseOrThrow(v.object({ until: v.date(), reason: v.string({ min: 1, max: 300 }) }), await readJson(c.req)))));
  return { app, users, svc };
}
