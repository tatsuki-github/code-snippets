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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'log-ingest', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const src = (c: Ctx) => { const x = c.params.source!; if (!/^[A-Za-z0-9_.-]{1,60}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  const isoQ = (c: Ctx, k: string) => { const x = c.url.searchParams.get(k) ?? undefined; if (x !== undefined && Number.isNaN(Date.parse(x))) throw new HttpError(422, `${k} は ISO 8601 で指定してください`, 'invalid'); return x === undefined ? undefined : new Date(x).toISOString(); };
  R.post('/api/ingest/:source/batches', async (c) => json(svc.ingest(actor(c), src(c), ...((b) => [b.batchId, b.events] as [string, any])(parseOrThrow(v.object({ batchId: v.string({ min: 1, max: 80 }), events: v.array(v.object({ id: v.string({ min: 1, max: 80 }), at: v.string({ max: 40 }), key: v.string({ min: 1, max: 40 }), value: v.number({ min: -1e12, max: 1e12 }) }), { max: 5000 }) }), await readJson(c.req))))));
  R.post('/api/ingest/:source/flush', (c) => json(svc.flushSource(actor(c), src(c))));
  R.post('/api/ingest/:source/late/reprocess', (c) => json(svc.reprocessLate(actor(c), src(c))));
  R.get('/api/ingest/:source/status', (c) => json(svc.status(src(c))));
  R.get('/api/ingest/:source/metrics', (c) => json(svc.metrics(src(c), { key: c.url.searchParams.get('key') ?? undefined, from: isoQ(c, 'from'), to: isoQ(c, 'to') })));
  return { app, users, svc };
}
