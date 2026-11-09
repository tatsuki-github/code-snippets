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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'daily-reports', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const bid = (c: Ctx) => { const n = Number(c.params.id); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  const q = (c: Ctx, k: string) => c.url.searchParams.get(k) ?? undefined;
  const monthQ = (c: Ctx) => { const m = q(c, 'month') ?? ''; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new HttpError(422, 'month は YYYY-MM で指定してください', 'invalid'); return m; };
  const mode = (c: Ctx) => { const m = q(c, 'compare') ?? 'yoy-weekday'; if (!['yoy-weekday', 'yoy-date', 'mom', 'wow'].includes(m)) throw new HttpError(422, 'compare が不正です', 'invalid'); return m as 'yoy-weekday'; };
  const metric = (c: Ctx) => { const m = q(c, 'metric') ?? 'sales'; if (m !== 'sales' && m !== 'visits') throw new HttpError(422, 'metric が不正です', 'invalid'); return m as 'sales'; };
  const dateQ = (c: Ctx, k: string) => { const d = q(c, k) ?? ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new HttpError(422, `${k} は YYYY-MM-DD で指定してください`, 'invalid'); return d; };
  R.post('/api/branches', async (c) => json(svc.addBranch(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }), region: v.string({ min: 1, max: 40 }) }), await readJson(c.req))), { status: 201 }));
  R.put('/api/branches/:id/reports', async (c) => json(svc.submit(actor(c), bid(c), parseOrThrow(v.object({ date: v.date(), sales: v.number({ int: true, min: 0, max: 100_000_000_000 }), visits: v.number({ int: true, min: 0, max: 1_000_000 }), note: v.string({ max: 1000 }).optional() }), await readJson(c.req)))));
  R.get('/api/dashboard', (c) => json(svc.dashboard({ month: monthQ(c), compare: mode(c), metric: metric(c) })));
  R.get('/api/dashboard.csv', (c) => new Response(svc.dashboardCsv({ month: monthQ(c), compare: mode(c), metric: metric(c) }), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  R.get('/api/series', (c) => { const by = q(c, 'by') ?? 'month'; if (!['week', 'month', 'quarter'].includes(by)) throw new HttpError(422, 'by が不正です', 'invalid'); return json(svc.series({ by: by as 'week', from: dateQ(c, 'from'), to: dateQ(c, 'to'), metric: metric(c), branchId: q(c, 'branchId') ? Number(q(c, 'branchId')) : undefined })); });
  R.get('/api/branches/:id/missing', (c) => json(svc.missing(bid(c), dateQ(c, 'from'), dateQ(c, 'to'))));
  return { app, users, svc };
}
