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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'smart-building', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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
  /** クエリの日付(YYYY-MM-DD)。形式だけでなく実在の日付かも確かめる(2026-13-01 や 2026-02-30 は 422) */
  const dateQ = (c: Ctx, k: string) => { const d = q(c, k) ?? ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`)) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) throw new HttpError(422, `${k} は YYYY-MM-DD の実在の日付で指定してください`, 'invalid'); return d; };
  const num = (c: Ctx, k = 'id') => { const n = Number(c.params[k]); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  void uuid;

  const date = v.date();
  const time = v.string({ pattern: /^([01]\d|2[0-3]):[0-5]\d$/ });
  const rule = v.object({ freq: v.enum(['daily', 'weekly', 'monthly'] as const), interval: v.number({ int: true, min: 1, max: 99 }).optional(), start: date, byWeekday: v.array(v.number({ int: true, min: 0, max: 6 }), { max: 7 }).optional(), byMonthDay: v.number({ int: true, min: 1, max: 31 }).optional(), nth: v.number({ int: true, min: -1, max: 4 }).optional(), until: date.optional(), count: v.number({ int: true, min: 1, max: 1000 }).optional() });
  R.post('/api/rooms', async (c) => json(svc.addRoom(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 40 }), floor: v.number({ int: true, min: -5, max: 100 }), capacity: v.number({ int: true, min: 1, max: 500 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/reservations', async (c) => json(svc.book(actor(c), parseOrThrow(v.object({ roomId: v.number({ int: true, min: 1 }), date, start: time, end: time, title: v.string({ min: 1, max: 80 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/series', async (c) => json(svc.bookSeries(actor(c), parseOrThrow(v.object({ roomId: v.number({ int: true, min: 1 }), title: v.string({ min: 1, max: 80 }), start: time, end: time, rule, onConflict: v.enum(['fail', 'skip'] as const).optional() }), await readJson(c.req))), { status: 201 }));
  R.delete('/api/series/:id', (c) => json(svc.cancelSeries(actor(c), num(c))));
  R.post('/api/jobs/extend-series', (c) => json(svc.extendSeries(actor(c))));
  R.post('/api/jobs/release-no-shows', (c) => json(svc.releaseNoShows(actor(c))));
  R.delete('/api/reservations/:id', (c) => json(svc.cancel(actor(c), num(c))));
  R.post('/api/reservations/:id/check-in', (c) => json(svc.checkIn(actor(c), num(c))));
  R.get('/api/rooms/:id/availability', (c) => json(svc.availability(num(c), dateQ(c, 'date'))));
  R.get('/api/rooms/:id/reservations', (c) => json(svc.list(num(c), dateQ(c, 'from'), dateQ(c, 'to'))));

  return { app, users, svc };
}
