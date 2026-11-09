import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, v } from './lib/validateInput';
import { IdempotencyConflictError } from './lib/sqliteIdempotency';
import { createService, MallError, type Actor } from './service';
import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };
const ticket = (c: Ctx) => { const t = c.params.ticket!; if (!/^[A-Z0-9-]{4,32}$/.test(t)) throw new HttpError(404, '駐車券が見つかりません', 'not_found'); return t; };

export function buildApp(cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'mall-app', accessTtlSec: cfg.accessTtlSec, defaultRole: 'member', now: () => now().getTime() });
  const svc = createService(cfg.db, { now });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(50_000));
  app.use(rateLimit({ limit: 3000, windowMs: 60_000 }));
  app.use(async (c, next) => {
    if (!c.url.pathname.startsWith('/api/') || c.url.pathname === '/api/auth/login' || c.url.pathname === '/api/auth/register') return next();
    return auth.authenticate()(c, async () => {
      const u = c.state.user as { id: string; role: Role };
      c.state.actor = { userId: Number(u.id), role: u.role } satisfies Actor;
      return next();
    });
  });
  auth.register(app, '/api/auth'); // 会員は自分で登録できる(ロールは member)
  type H = (c: Ctx) => Response | Promise<Response>;
  const guard = (fn: H): H => async (c) => {
    try { return await fn(c); } catch (e) {
      if (e instanceof MallError) throw new HttpError({ not_found: 404, forbidden: 403, invalid: 422, conflict: 409 }[e.code], e.message, e.code, e.details);
      if (e instanceof IdempotencyConflictError) throw new HttpError(422, '同じ Idempotency-Key が別の内容で使われています', 'idempotency_conflict');
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;

  R.post('/api/users', async (c) => {
    if (actor(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    const b = parseOrThrow(v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'staff'] as const) }), await readJson(c.req));
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });
  R.post('/api/parking/entries', async (c) => json(svc.enter(actor(c), parseOrThrow(v.object({ ticketNo: v.string({ pattern: /^[A-Z0-9-]{4,32}$/ }) }), await readJson(c.req)).ticketNo), { status: 201 }));
  R.post('/api/parking/:ticket/link', (c) => json(svc.link(actor(c), ticket(c))));
  R.get('/api/parking/:ticket/quote', (c) => json(svc.quote(actor(c), ticket(c))));
  R.post('/api/parking/:ticket/exit', (c) => {
    const key = c.req.headers.get('idempotency-key');
    if (!key) throw new HttpError(400, 'Idempotency-Key ヘッダーが必要です', 'idempotency_key_required');
    const r = svc.exit(actor(c), ticket(c), key);
    return json(r.value, { headers: r.replayed ? { 'idempotency-replayed': 'true' } : {} });
  });
  R.post('/api/receipts', async (c) => json(svc.addReceipt(actor(c), parseOrThrow(v.object({ memberId: v.number({ int: true, min: 1 }), tenantId: v.number({ int: true, min: 1 }), receiptNo: v.string({ max: 40 }), amount: v.number({ int: true, min: 1, max: 10_000_000 }), purchasedAt: v.dateTime() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/coupons', async (c) => json(svc.createCoupon(actor(c), parseOrThrow(v.object({ title: v.string({ max: 100 }), tenantId: v.number({ int: true, min: 1 }), validFrom: v.date(), validTo: v.date(), perMember: v.number({ int: true, min: 1, max: 10 }), totalLimit: v.number({ int: true, min: 1, max: 1_000_000 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/coupons/:id/claim', (c) => json(svc.claim(actor(c), Number(c.params.id)), { status: 201 }));
  R.post('/api/coupon-claims/:id/redeem', (c) => json(svc.redeem(actor(c), c.params.id!)));
  return { app, users, svc };
}
