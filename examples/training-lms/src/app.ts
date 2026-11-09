import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, v } from './lib/validateInput';
import { createService, LmsError, type Actor } from './service';
import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };

const choice = v.string({ max: 200 });
const Question = v.discriminated('kind', {
  single: v.object({ id: v.string({ max: 40 }), points: v.number({ int: true, min: 1, max: 100 }).optional(), choices: v.array(choice, { min: 2, max: 10 }), answer: choice }),
  multiple: v.object({ id: v.string({ max: 40 }), points: v.number({ int: true, min: 1, max: 100 }).optional(), choices: v.array(choice, { min: 2, max: 10 }), answer: v.array(choice, { min: 1, max: 10 }), partial: v.boolean().optional() }),
  text: v.object({ id: v.string({ max: 40 }), points: v.number({ int: true, min: 1, max: 100 }).optional(), answer: v.array(choice, { min: 1, max: 10 }) }),
});
const Questions = v.array(Question, { min: 1, max: 200 });
const Course = v.object({
  title: v.string({ max: 200 }), passPercent: v.number({ int: true, min: 0, max: 100 }), pick: v.number({ int: true, min: 1, max: 200 }).optional(),
  timeLimitMin: v.number({ int: true, min: 1, max: 600 }), maxAttempts: v.number({ int: true, min: 1, max: 20 }), cooldownMin: v.number({ int: true, min: 0, max: 10_080 }).optional(),
  validMonths: v.number({ int: true, min: 1, max: 120 }), renewWindowDays: v.number({ int: true, min: 0, max: 365 }).optional(), questions: Questions,
});
const Answers = v.record(v.unknown({ maxDepth: 2, maxNodes: 20 }), { max: 200 });

export function buildApp(cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'training-lms', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(cfg.db, { now });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(500_000));
  app.use(rateLimit({ limit: 3000, windowMs: 60_000 }));
  app.use(async (c, next) => {
    if (!c.url.pathname.startsWith('/api/') || c.url.pathname === '/api/auth/login') return next();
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
      if (e instanceof LmsError) throw new HttpError({ not_found: 404, forbidden: 403, invalid: 422, conflict: 409 }[e.code], e.message, e.code, e.details);
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)), put: (p: string, f: H) => app.put(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const uuid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };

  R.post('/api/users', async (c) => {
    if (actor(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    const b = parseOrThrow(v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'manager', 'learner'] as const) }), await readJson(c.req));
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });
  R.post('/api/courses', async (c) => json({ course: svc.createCourse(actor(c), parseOrThrow(Course, await readJson(c.req))) }, { status: 201 }));
  R.put('/api/courses/:id/questions', async (c) => json({ course: svc.updateQuestions(actor(c), uuid(c), parseOrThrow(v.object({ questions: Questions }), await readJson(c.req)).questions) }));
  R.post('/api/assignments', async (c) => json(svc.assign(actor(c), parseOrThrow(v.object({ courseId: v.string({ max: 36 }), userIds: v.array(v.number({ int: true, min: 1 }), { min: 1, max: 500 }), dueOn: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/courses/:id/attempts', (c) => json(svc.start(actor(c), uuid(c)), { status: 201 }));
  R.get('/api/attempts/:id', (c) => json(svc.getAttempt(actor(c), uuid(c))));
  R.post('/api/attempts/:id/submit', async (c) => json(svc.submit(actor(c), uuid(c), parseOrThrow(v.object({ answers: Answers }), await readJson(c.req)).answers as Record<string, string | string[]>)));
  R.get('/api/me/training', (c) => json({ training: svc.myTraining(actor(c)) }));
  R.get('/api/reports/compliance.csv', (c) => new Response(svc.complianceCsv(actor(c)), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="compliance.csv"' } }));
  return { app, users, svc };
}
