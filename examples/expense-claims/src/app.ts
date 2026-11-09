import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, readJsonOptional, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { parseOrThrow, v } from './lib/validateInput';
void parseOrThrow; void v;
import { createService, AppError, CATEGORIES, type Actor, type Category } from './service';

import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };

export function buildApp(cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'expense-claims', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  // ---- ルート ----
  const date = v.date(); const id = (c: Ctx) => num(c);
  R.get('/api/categories', () => json({ categories: svc.categories(), policy: svc.policy() }));
  R.post('/api/claims', async (c) => json(svc.createClaim(actor(c), parseOrThrow(v.object({ title: v.string({ min: 1, max: 100 }), advanceId: v.number({ int: true, min: 1 }).optional() }), await readJson(c.req))), { status: 201 }));
  R.get('/api/claims', (c) => json({ items: svc.list(actor(c), { status: q(c, 'status') }) }));
  R.get('/api/claims/:id', (c) => json(svc.get(actor(c), id(c))));
  R.delete('/api/claims/:id', (c) => json(svc.removeClaim(actor(c), id(c))));
  R.post('/api/claims/:id/lines', async (c) => { const b = parseOrThrow(v.object({
    date, category: v.enum(Object.keys(CATEGORIES) as [Category, ...Category[]]), description: v.string({ min: 1, max: 200 }), vendor: v.string({ min: 0, max: 100 }).optional(), invoiceNo: v.string({ min: 1, max: 40 }).optional(),
    amount: v.number({ int: true, min: 1, max: 100_000_000 }), rate: v.number({ int: true, min: 0, max: 10 }), attendees: v.number({ int: true, min: 1, max: 1000 }).optional(), receiptSha256: v.string({ pattern: /^sha256:[0-9a-f]{64}$/ }).optional(),
  }), await readJson(c.req));
    if (b.rate !== 10 && b.rate !== 8 && b.rate !== 0) throw new HttpError(422, '税率は 10・8・0(非課税など)で指定してください', 'invalid');
    return json(svc.addLine(actor(c), id(c), { ...b, rate: b.rate }), { status: 201 }); });
  R.delete('/api/claims/:id/lines/:lineId', (c) => json(svc.removeLine(actor(c), id(c), num(c, 'lineId'))));
  R.post('/api/claims/:id/submit', (c) => json(svc.submit(actor(c), id(c))));
  R.post('/api/claims/:id/withdraw', (c) => json(svc.withdraw(actor(c), id(c))));
  R.post('/api/claims/:id/revise', (c) => json(svc.revise(actor(c), id(c))));
  R.post('/api/claims/:id/approve', async (c) => json(svc.approve(actor(c), id(c), parseOrThrow(v.object({ note: v.string({ min: 1, max: 500 }).optional() }), (await readJsonOptional(c.req)) ?? {}).note)));
  R.post('/api/claims/:id/reject', async (c) => json(svc.reject(actor(c), id(c), parseOrThrow(v.object({ reason: v.string({ min: 1, max: 500 }) }), await readJson(c.req)).reason)));
  R.post('/api/advances', async (c) => json(svc.requestAdvance(actor(c), parseOrThrow(v.object({ amount: v.number({ int: true, min: 1, max: 10_000_000 }), purpose: v.string({ min: 1, max: 200 }) }), await readJson(c.req))), { status: 201 }));
  R.get('/api/advances', (c) => json({ items: svc.advances(actor(c)) }));
  R.post('/api/advances/:id/issue', (c) => json(svc.issueAdvance(actor(c), id(c))));
  R.put('/api/registry', async (c) => json(svc.setRegistry(actor(c), parseOrThrow(v.object({ invoiceNo: v.string({ min: 1, max: 40 }), registeredOn: date, revokedOn: date.optional() }), await readJson(c.req)))));
  R.post('/api/payments', async (c) => {
    const key = c.req.headers.get('idempotency-key'); if (!key) throw new HttpError(422, 'Idempotency-Key ヘッダーが必要です', 'invalid');
    const r = svc.pay(actor(c), key, parseOrThrow(v.object({ claimIds: v.array(v.number({ int: true, min: 1 }), { min: 1, max: 200 }), payDate: date }), await readJson(c.req)));
    return json(r.value, { status: r.replayed ? 200 : 201, headers: r.replayed ? { 'idempotent-replayed': 'true' } : {} });
  });
  const csv = (body: string, name: string) => new Response(body, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}"` } });
  R.get('/api/payments/:id/csv', (c) => csv(svc.paymentCsv(actor(c), id(c)), `payment-${id(c)}.csv`));
  R.get('/api/journal.csv', (c) => { const m = q(c, 'month') ?? ''; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new HttpError(422, 'month は YYYY-MM で指定してください', 'invalid'); return csv(svc.journal(actor(c), m), `journal-${m}.csv`); });
  R.get('/api/search', (c) => {
    const n = (k: string) => { const s = q(c, k); if (s === undefined) return undefined; const x = Number(s); if (!Number.isInteger(x) || x < 0) throw new HttpError(422, `${k} は 0 以上の整数で指定してください`, 'invalid'); return x; };
    return json({ items: svc.search(actor(c), { from: q(c, 'from') ? dateQ(c, 'from') : undefined, to: q(c, 'to') ? dateQ(c, 'to') : undefined, min: n('min'), max: n('max'), vendor: q(c, 'vendor') }) });
  });
  R.get('/api/ledger/verify', (c) => json(svc.verifyLedger(actor(c))));

  return { app, users, svc };
}
