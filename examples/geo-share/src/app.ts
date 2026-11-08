import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, onPath, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, v } from './lib/validateInput';
import { createLayers, GeoError, LIMITS, type Actor, type Query } from './layers';
import { userStore } from './repos';
import type { BBox, Position } from './lib/geoJson';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; now?: () => Date; log?: (l: Record<string, unknown>) => void; rate?: { global?: number; shared?: number } };

const layerBody = v.object({ name: v.string({ max: 100 }), description: v.string({ max: 1000, min: 0 }).optional() });
const shareBody = v.object({ email: v.string({ email: true, max: 254 }), permission: v.enum(['viewer', 'editor'] as const) });
const linkBody = v.object({ ttlHours: v.number({ min: 1, max: LIMITS.linkMaxHours }) });
const patchBody = v.object({ version: v.number({ int: true, min: 1 }), geometry: v.unknown({ maxDepth: 6, maxNodes: LIMITS.verticesPerFeature * 3 + 100 }).optional(), properties: v.record(v.unknown({ maxDepth: 5, maxNodes: 2000 }), { max: 100 }).optional() });
const userBody = v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'member'] as const).default('member') });

const nums = (s: string, n: number, name: string): number[] => {
  const a = s.split(',').map((x) => (x.trim() === '' ? NaN : Number(x)));
  if (a.length !== n || a.some((x) => !Number.isFinite(x))) throw new HttpError(422, `${name} は ${n} 個の数値をカンマ区切りで指定してください`, 'validation');
  return a;
};
/** クエリ文字列 → 検索条件。座標の範囲・矩形の向き・半径の上限を検査する。 */
export function parseQuery(u: URL): Query {
  const sp = u.searchParams;
  const q: Query = { limit: 200 };
  const limit = sp.get('limit');
  if (limit !== null) {
    const n = Number(limit);
    if (!Number.isInteger(n) || n < 1 || n > LIMITS.queryLimit) throw new HttpError(422, `limit は 1〜${LIMITS.queryLimit} の整数です`, 'validation');
    q.limit = n;
  }
  const lngLat = (n: number[], name: string) => { if (Math.abs(n[0]!) > 180 || Math.abs(n[1]!) > 90) throw new HttpError(422, `${name} の座標が範囲外です(経度,緯度の順)`, 'validation'); };
  const bbox = sp.get('bbox');
  if (bbox !== null) {
    const b = nums(bbox, 4, 'bbox');
    lngLat([b[0]!, b[1]!], 'bbox'); lngLat([b[2]!, b[3]!], 'bbox');
    if (b[0]! > b[2]! || b[1]! > b[3]!) throw new HttpError(422, 'bbox は 西,南,東,北 の順で指定してください(日付変更線をまたぐ範囲は未対応)', 'validation');
    q.bbox = b as BBox;
  }
  const near = sp.get('near');
  if (near !== null) {
    const n = nums(near, 2, 'near');
    lngLat(n, 'near');
    const radius = Number(sp.get('radius'));
    if (!Number.isFinite(radius) || radius <= 0 || radius > 100_000) throw new HttpError(422, 'near には radius(メートル、1〜100000)が必要です', 'validation');
    q.near = { lng: n[0]!, lat: n[1]!, radius };
  }
  const contains = sp.get('contains');
  if (contains !== null) {
    const n = nums(contains, 2, 'contains');
    lngLat(n, 'contains');
    q.contains = n as Position;
  }
  const type = sp.get('type');
  if (type !== null) {
    if (!['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'].includes(type)) throw new HttpError(422, 'type が正しくありません', 'validation');
    q.type = type;
  }
  return q;
}

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'geo-share', allowRegistration: false, now: () => now().getTime() });
  const layers = createLayers(db, now);
  const app = createApp({ onError: (e) => console.error(e) });

  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(20_000_000)); // 取り込みは最大 20MB(頂点数の上限は別に検査する)
  app.use(rateLimit({ limit: cfg.rate?.global ?? 1200, windowMs: 60_000 }));
  // 共有リンクは未認証なので、IP 単位で厳しめに制限する(トークンの総当たり対策)
  app.use(onPath('/api/shared', rateLimit({ limit: cfg.rate?.shared ?? 60, windowMs: 60_000 })));
  app.use(async (c, next) => {
    const p = c.url.pathname;
    if (!p.startsWith('/api/') || p === '/api/auth/login' || p.startsWith('/api/shared/')) return next();
    return auth.authenticate()(c, next);
  });
  auth.register(app, '/api/auth');

  const me = (c: Ctx): Actor => {
    const u = c.state.user as { id: string; role: 'admin' | 'member' };
    return { id: Number(u.id), role: u.role };
  };
  type H = (c: Ctx) => Response | Promise<Response>;
  const guard = (fn: H): H => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      if (e instanceof GeoError) {
        const status = { not_found: 404, forbidden: 403, conflict: 409, invalid: 422, too_broad: 422 }[e.code];
        throw new HttpError(status, e.message, e.code, e.details);
      }
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)), patch: (p: string, f: H) => app.patch(p, guard(f)), delete: (p: string, f: H) => app.delete(p, guard(f)) };

  R.post('/api/users', async (c) => {
    if (me(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    const b = parseOrThrow(userBody, await readJson(c.req));
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });

  R.post('/api/layers', async (c) => json({ layer: layers.createLayer(me(c), parseOrThrow(layerBody, await readJson(c.req))) }, { status: 201 }));
  R.get('/api/layers', (c) => json({ layers: layers.listLayers(me(c)) }));
  R.delete('/api/layers/:id', (c) => (layers.deleteLayer(me(c), c.params.id!), new Response(null, { status: 204 })));
  R.post('/api/layers/:id/shares', async (c) => {
    const b = parseOrThrow(shareBody, await readJson(c.req));
    layers.share(me(c), c.params.id!, b.email, b.permission);
    return json({ ok: true }, { status: 201 });
  });
  R.delete('/api/layers/:id/shares/:userId', (c) => (layers.unshare(me(c), c.params.id!, Number(c.params.userId)), new Response(null, { status: 204 })));
  R.post('/api/layers/:id/links', async (c) => json({ link: layers.createLink(me(c), c.params.id!, parseOrThrow(linkBody, await readJson(c.req)).ttlHours) }, { status: 201 }));
  R.delete('/api/layers/:id/links/:linkId', (c) => (layers.revokeLink(me(c), c.params.id!, c.params.linkId!), new Response(null, { status: 204 })));

  R.post('/api/layers/:id/features', async (c) => json(layers.addFeature(me(c), c.params.id!, await readJson(c.req, 1_000_000)), { status: 201 }));
  R.post('/api/layers/:id/import', async (c) => json(layers.importFeatures(me(c), c.params.id!, await readJson(c.req, 20_000_000)), { status: 201 }));
  R.get('/api/layers/:id/features', (c) => json(layers.queryLayer(me(c), c.params.id!, parseQuery(c.url))));
  R.get('/api/layers/:id/export', (c) => json(layers.exportLayer(me(c), c.params.id!), { headers: { 'content-type': 'application/geo+json; charset=utf-8', 'content-disposition': 'attachment; filename="layer.geojson"' } }));
  R.get('/api/layers/:id/stats', (c) => json(layers.stats(me(c), c.params.id!)));
  R.patch('/api/features/:id', async (c) => {
    const b = parseOrThrow(patchBody, await readJson(c.req, 1_000_000));
    return json({ feature: layers.updateFeature(me(c), c.params.id!, b as { version: number; geometry?: unknown; properties?: Record<string, unknown> }) });
  });
  R.delete('/api/features/:id', (c) => (layers.deleteFeature(me(c), c.params.id!), new Response(null, { status: 204 })));
  R.get('/api/features/:id/history', (c) => json({ history: layers.history(me(c), c.params.id!) }));

  // ログイン不要の閲覧専用(共有リンク)
  R.get('/api/shared/:token/features', (c) => json(layers.queryByLink(c.params.token!, parseQuery(c.url)), { headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } }));

  return { app, users, layers };
}
