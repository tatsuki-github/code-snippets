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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'interview-scheduler', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const uid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  const nid = (c: Ctx) => { const n = Number(c.params.id); if (!Number.isInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };
  const ids = (s: string | null) => (s ? s.split(',').map(Number) : []);
  const isoZ = () => v.string({ pattern: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/ });
  R.post('/api/interviewers', async (c) => json(svc.addInterviewer(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }) }), await readJson(c.req)).name), { status: 201 }));
  R.post('/api/interviewers/:id/busy', async (c) => json(svc.addBusy(actor(c), nid(c), parseOrThrow(v.object({ start: isoZ(), end: isoZ(), note: v.string({ max: 100 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/candidates', async (c) => json(svc.addCandidate(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 80 }), free: v.array(v.object({ start: isoZ(), end: isoZ() }), { min: 1, max: 50 }) }), await readJson(c.req))), { status: 201 }));
  R.get('/api/schedule/suggest', (c) => {
    const q = c.url.searchParams; const interviewerIds = ids(q.get('interviewers')); const durationMin = Number(q.get('durationMin') ?? 60);
    if (!interviewerIds.length || interviewerIds.some((n) => !Number.isInteger(n) || n < 1) || !Number.isInteger(durationMin) || durationMin < 15 || durationMin > 480) throw new HttpError(422, 'interviewers と durationMin(15〜480)を指定してください', 'invalid');
    for (const k of ['from', 'to']) if (q.get(k) && !/^\d{4}-\d{2}-\d{2}$/.test(q.get(k)!)) throw new HttpError(422, `${k} は YYYY-MM-DD で指定してください`, 'invalid');
    return json(svc.suggest({ candidateId: Number(q.get('candidateId')), interviewerIds, optionalIds: ids(q.get('optional')), durationMin, from: q.get('from') ?? undefined, to: q.get('to') ?? undefined, limit: Number(q.get('limit') ?? 10) || 10 }));
  });
  R.post('/api/interviews', async (c) => json(svc.propose(actor(c), parseOrThrow(v.object({ candidateId: v.number({ int: true, min: 1 }), interviewerIds: v.array(v.number({ int: true, min: 1 }), { min: 1, max: 5 }), start: isoZ(), durationMin: v.number({ int: true, min: 15, max: 480 }) }), await readJson(c.req))), { status: 201 }));
  R.get('/api/interviews/:id', (c) => json(svc.get(uid(c))));
  R.post('/api/interviews/:id/confirm', (c) => json(svc.confirm(actor(c), uid(c))));
  R.post('/api/interviews/:id/cancel', (c) => json(svc.cancel(actor(c), uid(c))));
  return { app, users, svc };
}
