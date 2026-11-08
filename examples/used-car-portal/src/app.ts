import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, onPath, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, v } from './lib/validateInput';
import { prefectureCode } from './lib/geo';
import { createPortal, LIMITS, PortalError, type Actor, type VEvent } from './portal';
import { dealerOfUser, userStore } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void; rate?: { global?: number; register?: number; upload?: number } };

const vehicleBody = v.object({
  chassisNo: v.string({ max: 30 }), maker: v.string({ max: 20 }), model: v.string({ max: 60 }), body: v.string({ max: 20 }), year: v.number({ int: true }), mileageKm: v.number({ int: true }),
  color: v.string({ max: 20 }), hybrid: v.boolean().default(false), prefecture: v.string({ max: 10 }), price: v.number({ int: true }), fees: v.number({ int: true }).default(0), description: v.string({ min: 0, max: 5000 }).default(''),
});
const vehiclePatch = v.object({ version: v.number({ int: true, min: 1 }), price: v.number({ int: true }).optional(), fees: v.number({ int: true }).optional(), mileageKm: v.number({ int: true }).optional(), description: v.string({ min: 0, max: 5000 }).optional(), color: v.string({ max: 20 }).optional() });
const inquiryBody = v.object({ name: v.string({ max: 50 }), phone: v.string({ max: 30 }).optional(), message: v.string({ max: 2000 }) });
const dealerBody = v.object({ name: v.string({ max: 100 }), prefecture: v.string({ max: 10 }), phone: v.string({ max: 30 }).optional() });
const userBody = v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'dealer'] as const), dealerId: v.string({ max: 64 }).optional() });

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  // 一般利用者は自己登録できる(role は常に member)。販売店スタッフと運営は運営が作る
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'used-car-portal', accessTtlSec: cfg.accessTtlSec, allowRegistration: true, defaultRole: 'member', now: () => now().getTime() });
  const portal = createPortal(db, now);
  const app = createApp({ onError: (e) => console.error(e) });

  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(6_000_000));
  app.use(rateLimit({ limit: cfg.rate?.global ?? 1200, windowMs: 60_000 }));
  app.use(onPath('/api/auth/register', rateLimit({ limit: cfg.rate?.register ?? 10, windowMs: 3600_000 }))); // 自己登録の大量作成を抑える
  const uploadLimit = rateLimit({ limit: cfg.rate?.upload ?? 600, windowMs: 3600_000 }); // 1 回だけ作る(状態を持つため)
  app.use((c, next) => (c.req.method === 'POST' && /^\/api\/vehicles\/[^/]+\/photos$/.test(c.url.pathname) ? uploadLimit(c, next) : next()));
  // 認証: 検索・詳細・画像は未ログインでも見られる(ログインしていれば販売店は自店の下書きも見える)。それ以外は要ログイン
  const PUBLIC = [/^\/api\/auth\/(login|register)$/];
  const OPTIONAL = [/^\/api\/search$/, /^\/api\/vehicles\/[^/]+$/, /^\/photos\/[^/]+$/];
  app.use(async (c, next) => {
    const p = c.url.pathname;
    if (PUBLIC.some((r) => r.test(p))) return next();
    const optional = c.req.method === 'GET' && OPTIONAL.some((r) => r.test(p));
    if (!p.startsWith('/api/') && !optional) return next();
    return auth.authenticate(optional)(c, async () => {
      const u = c.state.user as { id: string; role: Actor['role'] } | undefined;
      if (u) c.state.actor = { userId: Number(u.id), role: u.role, dealerId: u.role === 'dealer' ? dealerOfUser(db, Number(u.id)) : null } satisfies Actor;
      return next();
    });
  });
  auth.register(app, '/api/auth');

  type H = (c: Ctx) => Response | Promise<Response>;
  const guard = (fn: H): H => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      if (e instanceof PortalError) {
        const status = { not_found: 404, forbidden: 403, invalid: 422, conflict: 409, rate_limited: 429, mileage_rollback: 422 }[e.code];
        throw new HttpError(status, e.message, e.code, e.details);
      }
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)), patch: (p: string, f: H) => app.patch(p, guard(f)), put: (p: string, f: H) => app.put(p, guard(f)), delete: (p: string, f: H) => app.delete(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const maybeActor = (c: Ctx) => (c.state.actor as Actor | undefined) ?? null;
  const needAdmin = (c: Ctx) => { if (actor(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden'); };

  // ---- 運営
  R.post('/api/dealers', async (c) => {
    needAdmin(c);
    const b = parseOrThrow(dealerBody, await readJson(c.req));
    if (prefectureCode(b.prefecture) === null) throw new HttpError(422, '都道府県が正しくありません', 'validation');
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO dealers (id, name, prefecture, phone) VALUES (?, ?, ?, ?)').run(id, b.name, b.prefecture, b.phone ?? null);
    return json({ dealer: { id, name: b.name } }, { status: 201 });
  });
  R.post('/api/users', async (c) => {
    needAdmin(c);
    const b = parseOrThrow(userBody, await readJson(c.req));
    if (b.role === 'dealer' && (!b.dealerId || !db.prepare('SELECT 1 FROM dealers WHERE id = ?').get(b.dealerId))) throw new HttpError(422, '販売店スタッフには有効な dealerId が必要です', 'validation');
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role, b.role === 'dealer' ? b.dealerId : undefined);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });
  for (const ev of ['hide', 'unhide'] as const) R.post(`/api/admin/vehicles/:id/${ev}`, (c) => { needAdmin(c); return json({ vehicle: portal.transition(actor(c), c.params.id!, ev) }); });

  // ---- 公開
  R.get('/api/search', (c) => json(portal.search(c.url.searchParams), { headers: { 'cache-control': maybeActor(c) ? 'private, no-store' : 'public, max-age=30' } }));
  R.get('/api/vehicles/:id', (c) => json({ vehicle: portal.detail(maybeActor(c), c.params.id!) }));
  R.get('/photos/:id', (c) => {
    const p = portal.photo(maybeActor(c), c.params.id!);
    return new Response(p.data as unknown as BodyInit, { headers: { 'content-type': p.mime, 'cache-control': 'public, max-age=86400', 'content-disposition': 'inline' } });
  });

  // ---- 販売店
  R.get('/api/dealer/vehicles', (c) => json({ vehicles: portal.myVehicles(actor(c)) }));
  R.post('/api/vehicles', async (c) => json({ vehicle: portal.create(actor(c), parseOrThrow(vehicleBody, await readJson(c.req)) as never) }, { status: 201 }));
  R.patch('/api/vehicles/:id', async (c) => json(portal.update(actor(c), c.params.id!, parseOrThrow(vehiclePatch, await readJson(c.req)))));
  for (const ev of ['publish', 'unpublish', 'sell'] as const) R.post(`/api/vehicles/:id/${ev}`, (c) => json({ vehicle: portal.transition(actor(c), c.params.id!, ev as VEvent) }));
  R.post('/api/vehicles/:id/photos', async (c) => {
    const type = c.req.headers.get('content-type') ?? '';
    if (!/^image\/(jpeg|png)$/.test(type)) throw new HttpError(415, 'JPEG または PNG の画像を送ってください', 'unsupported_media_type');
    const len = Number(c.req.headers.get('content-length') ?? 0);
    if (len > LIMITS.photoBytes) throw new HttpError(413, `画像は ${LIMITS.photoBytes / 1024 / 1024}MB までです`, 'payload_too_large');
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    return json({ photo: portal.addPhoto(actor(c), c.params.id!, bytes) }, { status: 201 });
  });
  R.get('/api/inquiries', (c) => json({ inquiries: portal.inquiries(actor(c)) }));
  R.post('/api/inquiries/:id/read', (c) => (portal.markRead(actor(c), c.params.id!), json({ ok: true })));

  // ---- 一般利用者
  R.put('/api/favorites/:id', (c) => (portal.favorite(actor(c), c.params.id!, true), json({ ok: true })));
  R.delete('/api/favorites/:id', (c) => (portal.favorite(actor(c), c.params.id!, false), new Response(null, { status: 204 })));
  R.get('/api/favorites', (c) => json({ favorites: portal.favorites(actor(c)) }));
  R.post('/api/vehicles/:id/inquiries', async (c) => {
    if (actor(c).role !== 'member') throw new HttpError(403, 'お問い合わせは一般会員のみ行えます', 'forbidden');
    return json({ inquiry: portal.inquire(actor(c), c.params.id!, parseOrThrow(inquiryBody, await readJson(c.req))) }, { status: 201 });
  });

  return { app, users, portal };
}
