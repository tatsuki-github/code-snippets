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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'transit-timetable', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  R.post('/api/stops', async (c) => json(svc.addStop(actor(c), parseOrThrow(v.object({ id: v.string({ pattern: /^[A-Za-z0-9_-]{1,30}$/ }), name: v.string({ min: 1, max: 80 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/timetables/import', async (c) => json(svc.importCsv(actor(c), parseOrThrow(v.object({ csv: v.string({ max: 5_000_000 }) }), await readJson(c.req)).csv), { status: 201 }));
  R.put('/api/day-overrides', async (c) => json(svc.override(actor(c), parseOrThrow(v.object({ date: v.date(), dayType: v.enum(['weekday', 'saturday', 'holiday']), note: v.string({ max: 100 }).optional() }), await readJson(c.req)))));
  R.get('/api/stops/:id/next', (c) => {
    const date = c.url.searchParams.get('date'); const time = c.url.searchParams.get('time');
    const count = Number(c.url.searchParams.get('count') ?? 5) || 5; const route = c.url.searchParams.get('route') ?? undefined;
    if ((date === null) !== (time === null)) throw new HttpError(422, 'date と time は両方指定してください', 'invalid');
    if (date !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time!))) throw new HttpError(422, 'date は YYYY-MM-DD、time は HH:MM(00:00〜23:59)で指定してください', 'invalid');
    return json(date === null ? svc.nextNow(c.params.id!, count, route) : svc.next(c.params.id!, { date, time: time! }, count, route));
  });
  R.get('/api/stops/:id/last', (c) => { const d = c.url.searchParams.get('date') ?? ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new HttpError(422, 'date を YYYY-MM-DD で指定してください', 'invalid'); return json(svc.last(c.params.id!, d, c.url.searchParams.get('route') ?? undefined)); });
  return { app, users, svc };
}
