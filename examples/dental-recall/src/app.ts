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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'dental-recall', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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
  void q; void num; void uuid; void dateQ;

  const date = v.date();
  const asOf = (c: Ctx) => (q(c, 'asOf') === undefined ? undefined : dateQ(c, 'asOf'));
  const STATES = ['not_yet', 'remind', 'due', 'overdue', 'lapsed'] as const;
  const states = (c: Ctx) => { const x = q(c, 'states'); if (x === undefined) return undefined; const l = x.split(','); if (!l.every((e) => (STATES as readonly string[]).includes(e))) throw new HttpError(422, 'states が不正です', 'invalid'); return l as (typeof STATES)[number][]; };
  R.put('/api/settings/closed-days', async (c) => json(svc.setClosedWeekdays(actor(c), ...((b) => [b.weekdays, b.closedOnHolidays] as const)(parseOrThrow(v.object({ weekdays: v.array(v.number({ int: true, min: 0, max: 6 }), { max: 7 }), closedOnHolidays: v.boolean().optional() }), await readJson(c.req))))));
  R.post('/api/patients', async (c) => json(svc.addPatient(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 60 }), phone: v.string({ min: 1, max: 30 }), intervalMonths: v.number({ int: true, min: 1, max: 24 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.put('/api/patients/:id', async (c) => json(svc.updatePatient(actor(c), num(c), parseOrThrow(v.object({ optOut: v.boolean().optional(), intervalMonths: v.number({ int: true, min: 1, max: 24 }).optional() }), await readJson(c.req)))));
  R.post('/api/patients/:id/visits', async (c) => json(svc.recordVisit(actor(c), num(c), parseOrThrow(v.object({ date, kind: v.string({ min: 1, max: 30 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/patients/:id/contacts', async (c) => json(svc.logContact(actor(c), num(c), parseOrThrow(v.object({ date, channel: v.enum(['line', 'sms', 'phone', 'mail'] as const) }), await readJson(c.req))), { status: 201 }));
  R.get('/api/recalls', (c) => json(svc.recalls(asOf(c), states(c))));
  R.get('/api/recalls/call-list.csv', (c) => new Response(svc.callListCsv(asOf(c)), { headers: { 'content-type': 'text/csv; charset=utf-8' } }));

  return { app, users, svc };
}
