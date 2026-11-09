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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'vessel-tracking', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const q = (c: Ctx, k: string) => c.url.searchParams.get(k) ?? undefined;
  const num = (c: Ctx, k = 'id') => { const n = Number(c.params[k]); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  /** クエリの日付(YYYY-MM-DD)。形式だけでなく実在の日付かも確かめる(2026-13-01 や 2026-02-30 は 422) */
  const dateQ = (c: Ctx, k: string) => { const d = q(c, k) ?? ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`)) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) throw new HttpError(422, `${k} は YYYY-MM-DD の実在の日付で指定してください`, 'invalid'); return d; };
  void q; void num; void uuid; void dateQ;

  const iso = v.dateTime();
  const qIso = (c: Ctx, k: string) => { const x = q(c, k); if (x === undefined) return undefined; if (Number.isNaN(Date.parse(x))) throw new HttpError(422, `${k} は日時(ISO 8601)で指定してください`, 'invalid'); return x; };
  R.post('/api/vessels', async (c) => json(svc.addVessel(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }), mmsi: v.string({ pattern: /^\d{9}$/ }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/zones', async (c) => json(svc.addZone(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 60 }), lat: v.number({ min: -90, max: 90 }), lon: v.number({ min: -180, max: 180 }), radiusM: v.number({ min: 1, max: 100_000 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/vessels/:id/positions', async (c) => json(svc.addPositions(actor(c), num(c), parseOrThrow(v.object({ positions: v.array(v.object({ t: iso, lat: v.number({ min: -90, max: 90 }), lon: v.number({ min: -180, max: 180 }) }), { min: 1, max: 1000 }) }), await readJson(c.req)).positions), { status: 201 }));
  R.get('/api/vessels/:id/track', (c) => json(svc.track(num(c), qIso(c, 'from'), qIso(c, 'to'))));
  R.get('/api/vessels/:id/visits', (c) => json(svc.visits(num(c), qIso(c, 'from'), qIso(c, 'to'), q(c, 'minDwellMin') ? Number(q(c, 'minDwellMin')) : 0)));
  R.get('/api/vessels/:id/eta', (c) => json(svc.eta(num(c), Number(q(c, 'zoneId')))));
  R.get('/api/zones/:id/vessels', (c) => json(svc.inside(num(c))));

  return { app, users, svc };
}
