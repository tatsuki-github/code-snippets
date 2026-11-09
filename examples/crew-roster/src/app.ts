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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'crew-roster', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const ym = (c: Ctx) => { const x = c.url.searchParams.get('month') ?? ''; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(x)) throw new HttpError(422, 'month は YYYY-MM で指定してください', 'invalid'); return x; };
  const num = (c: Ctx) => { const n = Number(c.params.id); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  const rulesSchema = v.object({
    minRestMin: v.number({ int: true, min: 0, max: 100_000 }).optional(), maxDutyMin: v.number({ int: true, min: 0, max: 100_000 }).optional(), maxConsecutiveDays: v.number({ int: true, min: 0, max: 366 }).optional(),
    windows: v.array(v.object({ days: v.number({ int: true, min: 1, max: 366 }), maxMin: v.number({ int: true, min: 0, max: 1_000_000 }) }), { max: 5 }).optional(),
    nightLimit: v.object({ days: v.number({ int: true, min: 1, max: 366 }), maxCount: v.number({ int: true, min: 0, max: 366 }) }).optional(),
    daysOff: v.object({ days: v.number({ int: true, min: 1, max: 366 }), off: v.number({ int: true, min: 0, max: 366 }) }).optional(),
  });
  R.post('/api/crew', async (c) => json(svc.addCrew(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }), role: v.enum(['captain', 'first_officer', 'cabin']) }), await readJson(c.req))), { status: 201 }));
  R.get('/api/rules', (c) => json(svc.getRules()));
  R.put('/api/rules', async (c) => json(svc.setRules(actor(c), parseOrThrow(rulesSchema, await readJson(c.req)))));
  R.post('/api/crew/:id/duties', async (c) => json(svc.assign(actor(c), num(c), parseOrThrow(v.object({ start: v.dateTime(), end: v.dateTime(), minutes: v.number({ int: true, min: 0, max: 100_000 }).optional(), label: v.string({ max: 60 }).optional(), override: v.string({ min: 1, max: 300 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.delete('/api/duties/:id', (c) => json(svc.remove(actor(c), c.params.id!)));
  R.get('/api/crew/:id/month', (c) => json(svc.month(num(c), ym(c))));
  R.get('/api/roster/summary', (c) => json(svc.summary(ym(c))));
  R.get('/api/roster/summary.csv', (c) => new Response(svc.summaryCsv(ym(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  return { app, users, svc };
}
