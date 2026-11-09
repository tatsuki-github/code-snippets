import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readBytes, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, queryObject, v } from './lib/validateInput';
import { createService, EnError, PRICES, type Actor, type Size } from './service';
import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void };
const PHOTO_MAX = 5 * 1024 * 1024;

export function buildApp(cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'hoikuen', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(cfg.db, { now });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  // 写真の登録だけ大きな本文を許す(上限は readBytes で読みながら確認する)
  const small = bodyLimit(100_000);
  app.use((c, next) => (c.req.method === 'POST' && /^\/api\/albums\/\d+\/photos$/.test(c.url.pathname) ? next() : small(c, next)));
  app.use(rateLimit({ limit: 3000, windowMs: 60_000 }));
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
      if (e instanceof EnError) throw new HttpError({ not_found: 404, forbidden: 403, invalid: 422, conflict: 409 }[e.code], e.message, e.code, e.details);
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const id = (c: Ctx) => { const n = Number(c.params.id); if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(404, '見つかりません', 'not_found'); return n; };

  R.post('/api/users', async (c) => {
    if (actor(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    const b = parseOrThrow(v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'teacher', 'guardian'] as const) }), await readJson(c.req));
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: Number(created.id), email: created.email, role: created.role } }, { status: 201 });
  });
  R.post('/api/classes', async (c) => json(svc.createClass(actor(c), parseOrThrow(v.object({ fiscalYear: v.number({ int: true, min: 2000, max: 2100 }), classAge: v.number({ int: true, min: 0, max: 5 }), name: v.string({ max: 40 }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/children', async (c) => json(svc.admit(actor(c), parseOrThrow(v.object({ name: v.string({ max: 60 }), birthDate: v.date({ min: '2000-01-01' }) }), await readJson(c.req))), { status: 201 }));
  R.post('/api/children/:id/guardians', async (c) => json(svc.linkGuardian(actor(c), parseOrThrow(v.object({ userId: v.number({ int: true, min: 1 }) }), await readJson(c.req)).userId, id(c)), { status: 201 }));
  R.post('/api/years/:id/promote', (c) => json(svc.promote(actor(c), id(c))));
  R.post('/api/notices', async (c) => json(svc.postNotice(actor(c), parseOrThrow(v.object({ title: v.string({ max: 100 }), body: v.string({ max: 10_000 }), classIds: v.array(v.number({ int: true, min: 1 }), { max: 20 }).default([]), publishAt: v.dateTime() }), await readJson(c.req))), { status: 201 }));
  R.get('/api/notices', (c) => json({ notices: svc.listNotices(actor(c)) }));
  R.get('/api/notices/:id', (c) => json({ notice: svc.readNotice(actor(c), id(c)) }));
  R.get('/api/notices/:id/reads', (c) => json(svc.readStatus(actor(c), id(c))));
  R.post('/api/albums', async (c) => json(svc.createAlbum(actor(c), parseOrThrow(v.object({ title: v.string({ max: 100 }), saleFrom: v.date(), saleTo: v.date() }), await readJson(c.req))), { status: 201 }));
  R.post('/api/albums/:id/photos', async (c) => {
    if (!/^image\/(jpeg|png)$/.test(c.req.headers.get('content-type') ?? '')) throw new HttpError(415, 'JPEG か PNG の画像を送ってください', 'unsupported_media_type');
    const q = parseOrThrow(v.object({ children: v.string({ pattern: /^\d+(,\d+){0,49}$/ }) }), queryObject(c.url));
    return json(svc.addPhoto(actor(c), id(c), await readBytes(c.req, PHOTO_MAX), q.children.split(',').map(Number)), { status: 201 });
  });
  R.get('/api/albums/:id/photos', (c) => json(svc.albumPhotos(actor(c), id(c))));
  R.get('/api/photos/:id', (c) => {
    const p = svc.photoBytes(actor(c), id(c));
    return new Response(p.bytes, { headers: { 'content-type': p.mime, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
  });
  const sizes = Object.keys(PRICES) as Size[];
  R.post('/api/orders', async (c) => json(svc.order(actor(c), parseOrThrow(v.object({ items: v.array(v.object({ photoId: v.number({ int: true, min: 1 }), size: v.enum(sizes as [Size, ...Size[]]), qty: v.number({ int: true, min: 1, max: 20 }) }), { min: 1, max: 100 }) }), await readJson(c.req)).items), { status: 201 }));
  return { app, users, svc };
}
