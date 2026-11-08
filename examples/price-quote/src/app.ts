import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readBytes, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, queryObject, v } from './lib/validateInput';
import { createService, QuoteError, type Actor } from './service';
import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };
export const MAX_FEED_BYTES = 5 * 1024 * 1024;

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'price-quote', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(db, { now });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(MAX_FEED_BYTES + 100_000));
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
      if (e instanceof QuoteError) throw new HttpError({ not_found: 404, forbidden: 403, invalid: 422, conflict: 409, duplicate_file: 409, blocked: 422, ack_required: 422, stale_feed: 409, expired: 409, price_changed: 409 }[e.code], e.message, e.code, e.details);
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const uuid = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '見つかりません', 'not_found'); return x; };

  R.post('/api/users', async (c) => {
    if (actor(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    const b = parseOrThrow(v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'buyer', 'appraiser', 'approver'] as const) }), await readJson(c.req));
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });

  // 価格フィード: 本文はファイルのバイト列そのもの(CSV / xlsx)。ファイル名は X-File-Name
  R.post('/api/feeds', async (c) => {
    const q = parseOrThrow(v.object({ supplier: v.string({ min: 1, max: 60 }) }), queryObject(c.url));
    const bytes = await readBytes(c.req, MAX_FEED_BYTES);
    return json({ feed: svc.uploadFeed(actor(c), { supplier: q.supplier, fileName: decodeURIComponent(c.req.headers.get('x-file-name') ?? 'feed'), bytes }) }, { status: 201 });
  });
  R.get('/api/feeds/:id', (c) => json({ feed: svc.getFeed(actor(c), uuid(c)) }));
  R.post('/api/feeds/:id/approve', async (c) => json({ feed: svc.approveFeed(actor(c), uuid(c), parseOrThrow(v.object({ acknowledge: v.boolean().optional(), reason: v.string({ max: 300 }).optional() }), await readJson(c.req))) }));
  R.post('/api/feeds/:id/reject', (c) => json({ feed: svc.rejectFeed(actor(c), uuid(c)) }));

  R.get('/api/products', (c) => json({ products: svc.products(actor(c), parseOrThrow(v.object({ category: v.string({ max: 60 }).optional(), q: v.string({ max: 60 }).optional() }), queryObject(c.url))) }));
  R.get('/api/products/:sku/history', (c) => json({ history: svc.history(actor(c), c.params.sku!) }));
  R.post('/api/rulesets', async (c) => json(svc.addRuleset(actor(c), await readJson(c.req)), { status: 201 }));

  R.post('/api/quotes', async (c) => {
    const b = parseOrThrow(v.object({
      customer: v.string({ min: 1, max: 100 }), tier: v.string({ pattern: /^[a-z]{1,20}$/ }),
      items: v.array(v.object({ sku: v.string({ max: 40 }), qty: v.number({ int: true, min: 1, max: 100_000 }), condition: v.string({ pattern: /^[A-Z]$/ }), ageMonths: v.number({ int: true, min: 0, max: 600 }) }), { min: 1, max: 200 }),
    }), await readJson(c.req));
    return json({ quote: svc.createQuote(actor(c), b) }, { status: 201 });
  });
  R.get('/api/quotes/:id', (c) => json({ quote: svc.getQuote(actor(c), uuid(c)) }));
  R.post('/api/quotes/:id/accept', (c) => json({ quote: svc.acceptQuote(actor(c), uuid(c)) }));
  R.post('/api/quotes/:id/cancel', (c) => json({ quote: svc.cancelQuote(actor(c), uuid(c)) }));
  return { app, users, svc };
}
