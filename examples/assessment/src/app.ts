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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'assessment', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(cfg.db, { now });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(200_000));
  app.use(rateLimit({ limit: 6000, windowMs: 60_000 }));
  app.use(async (c, next) => {
    if (c.url.pathname === '/api/auth/login' || c.url.pathname.startsWith('/api/take/')) return next(); // 受検者は招待トークンで認可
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
  const tok = (c: Ctx) => { const x = c.params.token!; if (!/^[A-Za-z0-9_-]{20,80}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };
  const question = v.object({ id: v.string({ pattern: /^[A-Za-z0-9_-]{1,30}$/ }), scale: v.string({ min: 1, max: 30 }), kind: v.enum(['single']), points: v.number({ int: true, min: 1, max: 100 }).optional(), choices: v.array(v.string({ min: 1, max: 200 }), { min: 2, max: 8 }), answer: v.string({ min: 1, max: 200 }) });
  R.post('/api/assessments', async (c) => json(svc.create(actor(c), parseOrThrow(v.object({ title: v.string({ min: 1, max: 120 }), timeLimitMin: v.number({ int: true, min: 1, max: 240 }), questions: v.array(question, { min: 1, max: 300 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/assessments/:id/invitations', async (c) => json(svc.invite(actor(c), aid(c), parseOrThrow(v.object({ candidateName: v.string({ min: 1, max: 80 }) }), await readJson(c.req)).candidateName), { status: 201 }));
  R.get('/api/assessments/:id/report', (c) => json(svc.report(aid(c))));
  R.get('/api/assessments/:id/report.csv', (c) => new Response(svc.reportCsv(aid(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));
  // 受検者(ログインなし)。招待トークンが認可
  R.post('/api/take/:token/start', (c) => json(svc.start(tok(c))));
  R.put('/api/take/:token/answers', async (c) => json(svc.save(tok(c), parseOrThrow(v.object({ answers: v.record(v.string({ max: 200 })) }), await readJson(c.req)).answers)));
  R.post('/api/take/:token/submit', (c) => json(svc.submit(tok(c))));
  return { app, users, svc };
}
