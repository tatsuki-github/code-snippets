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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'assembly', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const aid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  R.post('/api/members', async (c) => json(svc.addMember(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }), unit: v.string({ min: 1, max: 20 }), votes: v.number({ int: true, min: 1, max: 100_000 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/assemblies', async (c) => json(svc.create(actor(c), parseOrThrow(v.object({ title: v.string({ min: 1, max: 120 }), heldOn: v.date() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/assemblies/:id/agenda', async (c) => json(svc.addAgenda(actor(c), aid(c), parseOrThrow(v.object({ title: v.string({ min: 1, max: 200 }), kind: v.enum(['ordinary', 'special', 'rebuild']) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/assemblies/:id/notify', (c) => json(svc.notify(actor(c), aid(c))));
  R.post('/api/assemblies/:id/ballots', async (c) => json(svc.submit(actor(c), aid(c), parseOrThrow(v.object({ memberId: v.number({ int: true, min: 1 }), how: v.enum(['attend', 'proxy', 'written']), votes: v.array(v.object({ no: v.number({ int: true, min: 1 }), vote: v.enum(['for', 'against', 'abstain']) }), { min: 1, max: 100 }) }), await readJson(c.req)))));
  R.post('/api/assemblies/:id/close', (c) => json(svc.close(actor(c), aid(c))));
  R.get('/api/assemblies/:id/results', (c) => json(svc.results(aid(c))));
  R.get('/api/assemblies/:id/results.csv', (c) => new Response(svc.resultsCsv(aid(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  return { app, users, svc };
}
