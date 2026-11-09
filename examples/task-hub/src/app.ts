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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'task-hub', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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
      c.state.actor = { userId: Number(u.id), email: String((u as { email?: string }).email ?? ''), role: u.role } satisfies Actor;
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

  const raw = v.object({ source: v.string({ min: 1, max: 40 }), externalId: v.string({ min: 1, max: 80 }), title: v.string({ min: 1, max: 500 }), status: v.string({ max: 60 }).optional(), priority: v.string({ max: 40 }).optional(), due: v.string({ max: 40 }).optional(), assignee: v.string({ max: 200 }).optional(), createdAt: v.number({ min: 0, max: 4e12 }).optional(), updatedAt: v.number({ min: 0, max: 4e12 }).optional(), blockedBy: v.array(v.string({ min: 1, max: 80 }), { max: 50 }).optional(), url: v.string({ max: 500 }).optional() });
  R.put('/api/sources/:source', async (c) => json(svc.setSource(actor(c), c.params.source!, parseOrThrow(v.object({ status: v.record(v.enum(['open', 'in_progress', 'blocked', 'done'] as const), { max: 100 }), priority: v.record(v.number({ int: true, min: 1, max: 4 }), { max: 100 }) }), await readJson(c.req)) as never)));
  R.post('/api/sync/:source', async (c) => { const b = parseOrThrow(v.object({ tasks: v.array(raw, { max: 2000 }), mode: v.enum(['partial', 'full'] as const).optional() }), await readJson(c.req)); return json(svc.sync(actor(c), c.params.source!, b.tasks as never, b.mode)); });
  R.get('/api/tasks', (c) => json(svc.list({ assignee: q(c, 'assignee'), status: q(c, 'status'), source: q(c, 'source'), includeDone: q(c, 'includeDone') === '1' })));
  R.get('/api/my/tasks', (c) => json(svc.mine(actor(c))));
  R.get('/api/duplicates', () => json(svc.duplicates()));
  R.post('/api/duplicates/merge', async (c) => { const b = parseOrThrow(v.object({ keep: v.string({ min: 1, max: 140 }), duplicates: v.array(v.string({ min: 1, max: 140 }), { min: 1, max: 50 }) }), await readJson(c.req)); return json(svc.merge(actor(c), b.keep, b.duplicates), { status: 201 }); });
  R.delete('/api/duplicates/:key', (c) => json(svc.unmerge(actor(c), decodeURIComponent(c.params.key!))));

  return { app, users, svc };
}
