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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'ad-pacing', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(cfg.db, { now });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(200_000));
  app.use(rateLimit({ limit: 1_000_000, windowMs: 60_000 }));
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

  const cid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  R.post('/api/campaigns', async (c) => json(svc.create(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }), dailyBudget: v.number({ int: true, min: 1, max: 1_000_000_000 }).optional(), totalBudget: v.number({ int: true, min: 1, max: 100_000_000_000 }).optional(), startOn: v.date(), endOn: v.date(), hourWeights: v.array(v.number({ min: 0, max: 1000 }), { min: 24, max: 24 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/campaigns/:id/auction', async (c) => json(svc.auction(cid(c), parseOrThrow(v.object({ requestId: v.string({ min: 1, max: 80 }), cost: v.number({ int: true, min: 0, max: 1_000_000 }) }), await readJson(c.req)))));
  R.post('/api/campaigns/:id/refund', async (c) => json(svc.refund(actor(c), cid(c), parseOrThrow(v.object({ requestId: v.string({ min: 1, max: 80 }) }), await readJson(c.req)).requestId)));
  R.get('/api/campaigns/:id/pacing', (c) => json(svc.pacing(cid(c))));
  return { app, users, svc };
}
