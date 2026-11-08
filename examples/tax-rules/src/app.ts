import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, queryObject, v } from './lib/validateInput';
import { stringifyCsv } from './lib/csv';
import { createService, TaxError, type Actor } from './service';
import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };

const date = v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ });
const tenant = v.string({ min: 1, max: 60 });
const yen = v.number({ int: true, min: -1_000_000_000, max: 1_000_000_000 });
const kind = v.enum(['consumption', 'insurance'] as const);

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'tax-rules', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(db, { now });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(200_000));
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
      if (e instanceof TaxError) throw new HttpError({ not_found: 404, forbidden: 403, invalid: 422, conflict: 409, stale_impact: 409, retroactive: 422 }[e.code], e.message, e.code, e.details);
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const uuid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };

  R.post('/api/users', async (c) => {
    if (actor(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    const b = parseOrThrow(v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'accountant', 'approver'] as const) }), await readJson(c.req));
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });

  // 計算(いずれも、取引日・対象期間・対象月の版で計算し、使った版を結果に残す)
  R.post('/api/calc/invoice', async (c) => {
    const b = parseOrThrow(v.object({ tenant, supplyDate: date, lines: v.array(v.object({ amount: yen, category: v.enum(['standard', 'reduced', 'exempt'] as const) }), { min: 1, max: 500 }) }), await readJson(c.req));
    return json(svc.calc(actor(c), b.tenant, 'invoice', { supplyDate: b.supplyDate, lines: b.lines }), { status: 201 });
  });
  R.post('/api/calc/subscription', async (c) => {
    const b = parseOrThrow(v.object({ tenant, from: date, to: date, amount: v.number({ int: true, min: 0, max: 1_000_000_000 }), category: v.enum(['standard', 'reduced'] as const) }), await readJson(c.req));
    return json(svc.calc(actor(c), b.tenant, 'subscription', { from: b.from, to: b.to, amount: b.amount, category: b.category }), { status: 201 });
  });
  R.post('/api/calc/insurance', async (c) => {
    const b = parseOrThrow(v.object({ tenant, month: v.string({ pattern: /^\d{4}-(0[1-9]|1[0-2])$/ }), remuneration: v.number({ int: true, min: 0, max: 10_000_000 }) }), await readJson(c.req));
    return json(svc.calc(actor(c), b.tenant, 'insurance', { month: b.month, remuneration: b.remuneration }), { status: 201 });
  });
  R.get('/api/calcs/:id', (c) => json({ calc: svc.getCalc(actor(c), uuid(c)) }));
  R.get('/api/calcs/:id/verify', (c) => json(svc.verify(actor(c), uuid(c))));

  // 設定の参照と改正
  R.get('/api/params/:kind', (c) => json({ versions: svc.timeline(actor(c), c.params.kind as never) }));
  R.get('/api/params/:kind/at', (c) => json({ version: svc.at(actor(c), c.params.kind as never, parseOrThrow(v.object({ date }), queryObject(c.url)).date) }));
  R.post('/api/proposals', async (c) => {
    const b = parseOrThrow(v.object({ kind, validFrom: date, value: v.record(v.unknown()), source: v.string({ min: 1, max: 300 }) }), await readJson(c.req));
    return json(svc.propose(actor(c), b), { status: 201 });
  });
  R.get('/api/proposals/:id/impact', (c) => json(svc.impact(actor(c), uuid(c))));
  R.get('/api/proposals/:id/impact.csv', (c) => {
    const rows = svc.impact(actor(c), uuid(c)).changes;
    const body = stringifyCsv([['番号', 'テナント', '種別', '変更前', '変更後', '差額'], ...rows.map((r) => [r.number, r.tenant, r.type, r.beforeTotal, r.afterTotal, r.delta])], { bom: true, guardFormulas: true });
    return new Response(body, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="impact.csv"' } });
  });
  R.post('/api/proposals/:id/approve', async (c) => json(svc.approve(actor(c), uuid(c), parseOrThrow(v.object({ impactHash: v.string({ max: 100 }), allowRetroactive: v.boolean().optional() }), await readJson(c.req)))));
  R.post('/api/proposals/:id/reject', async (c) => json(svc.reject(actor(c), uuid(c), parseOrThrow(v.object({ reason: v.string({ min: 1, max: 300 }) }), await readJson(c.req)).reason)));
  R.get('/api/proposals/:id/adjustments', (c) => json({ adjustments: svc.adjustments(actor(c), uuid(c)) }));
  return { app, users, svc };
}
