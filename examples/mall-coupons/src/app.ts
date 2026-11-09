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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'mall-coupons', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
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

  const iso = v.dateTime();
  const hm = v.string({ pattern: /^([01]\d|2[0-3]):[0-5]\d$/ });
  const rule = v.object({ kind: v.enum(['percent', 'fixed'] as const), value: v.number({ min: 0.01, max: 1e6 }), maxDiscount: v.number({ int: true, min: 0, max: 1e7 }).optional(), minSpend: v.number({ int: true, min: 0, max: 1e8 }).optional(), validFrom: iso.optional(), validUntil: iso.optional(), windows: v.array(v.object({ days: v.array(v.number({ int: true, min: 0, max: 6 }), { min: 1, max: 7 }), from: hm, to: hm }), { max: 10 }).optional(), stores: v.array(v.string({ min: 1, max: 60 }), { max: 50 }).optional(), categories: v.array(v.string({ min: 1, max: 40 }), { max: 50 }).optional(), segments: v.array(v.string({ min: 1, max: 40 }), { max: 20 }).optional(), firstPurchaseOnly: v.boolean().optional(), perUserLimit: v.number({ int: true, min: 1, max: 1000 }).optional(), perUserPerDayLimit: v.number({ int: true, min: 1, max: 1000 }).optional(), totalQuota: v.number({ int: true, min: 1, max: 1e9 }).optional(), exclusiveGroup: v.string({ min: 1, max: 40 }).optional(), exclusive: v.boolean().optional() });
  const cart = v.object({ store: v.string({ min: 1, max: 60 }), items: v.array(v.object({ sku: v.string({ min: 1, max: 40 }), category: v.string({ min: 1, max: 40 }), price: v.number({ int: true, min: 0, max: 1e7 }), qty: v.number({ int: true, min: 1, max: 999 }) }), { min: 1, max: 100 }), couponIds: v.array(v.number({ int: true, min: 1 }), { max: 10 }).optional() });
  const toRule = (r: Record<string, unknown>) => ({ ...r, ...(r.validFrom ? { validFrom: Date.parse(r.validFrom as string) } : {}), ...(r.validUntil ? { validUntil: Date.parse(r.validUntil as string) } : {}) });
  R.put('/api/members/:id/segments', async (c) => json(svc.setSegments(actor(c), num(c), parseOrThrow(v.object({ segments: v.array(v.string({ min: 1, max: 40 }), { max: 20 }) }), await readJson(c.req)).segments)));
  R.post('/api/coupons', async (c) => { const b = parseOrThrow(v.object({ code: v.string({ min: 1, max: 40, pattern: /^[A-Za-z0-9_-]+$/ }), title: v.string({ min: 1, max: 80 }), rule, claimRequired: v.boolean().optional() }), await readJson(c.req)); return json(svc.addCoupon(actor(c), { ...b, rule: toRule(b.rule as never) as never }), { status: 201 }); });
  R.post('/api/coupons/:id/claim', (c) => json(svc.claim(actor(c), num(c)), { status: 201 }));
  R.post('/api/cart/preview', async (c) => json(svc.preview(actor(c), parseOrThrow(cart, await readJson(c.req)))));
  R.post('/api/orders', async (c) => {
    const key = c.req.headers.get('idempotency-key');
    if (!key) throw new HttpError(422, 'Idempotency-Key ヘッダーが必要です', 'invalid');
    return json(svc.order(actor(c), parseOrThrow(cart, await readJson(c.req)), key), { status: 201 });
  });

  return { app, users, svc };
}
