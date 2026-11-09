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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'doc-archive', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const level = v.enum(['view', 'edit', 'delete', 'manage'] as const);
  R.post('/api/groups', async (c) => json(svc.addGroup(actor(c), ...((b) => [b.name, b.userIds] as const)(parseOrThrow(v.object({ name: v.string({ min: 1, max: 40, pattern: /^[A-Za-z0-9_-]+$/ }), userIds: v.array(v.number({ int: true, min: 1 }), { max: 500 }) }), await readJson(c.req))) ), { status: 201 }));
  R.post('/api/nodes', async (c) => { const b = parseOrThrow(v.object({ parentId: v.number({ int: true, min: 1 }).optional(), kind: v.enum(['folder', 'document'] as const), name: v.string({ min: 1, max: 200 }) }), await readJson(c.req)); return json(svc.create(actor(c), { ...b, parentId: b.parentId ?? null }), { status: 201 }); });
  R.get('/api/nodes/:id', (c) => json(svc.get(actor(c), num(c))));
  R.get('/api/tree', (c) => json(svc.tree(actor(c))));
  R.put('/api/nodes/:id/acl', async (c) => json(svc.setAcl(actor(c), num(c), parseOrThrow(v.object({ entries: v.array(v.object({ principal: v.string({ min: 1, max: 60 }), allow: level.optional(), deny: level.optional() }), { max: 100 }) }), await readJson(c.req)).entries as never)));
  R.put('/api/nodes/:id/inherit', async (c) => json(svc.setInherit(actor(c), num(c), parseOrThrow(v.object({ inherit: v.boolean() }), await readJson(c.req)).inherit)));
  R.post('/api/documents/:id/versions', async (c) => json(svc.addVersion(actor(c), num(c), parseOrThrow(v.object({ sha256: v.string({ pattern: /^[0-9a-fA-F]{64}$/ }), size: v.number({ int: true, min: 0, max: 1e11 }) }), await readJson(c.req))), { status: 201 }));
  R.put('/api/nodes/:id/parent', async (c) => json(svc.move(actor(c), num(c), parseOrThrow(v.object({ parentId: v.number({ int: true, min: 1 }).optional() }), await readJson(c.req)).parentId ?? null)));
  R.delete('/api/nodes/:id', (c) => json(svc.remove(actor(c), num(c))));
  R.post('/api/nodes/:id/restore', (c) => json(svc.restore(actor(c), num(c))));

  return { app, users, svc };
}
