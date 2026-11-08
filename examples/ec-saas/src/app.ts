import type { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, onPath, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, v } from './lib/validateInput';
import { sqliteIdempotency, IdempotencyConflictError } from './lib/sqliteIdempotency';
import { isPublicHttpsUrl, resolvesToPublic } from './lib/safeUrl';
import { createShop, ShopError, type ShopConfig } from './shop';
import { transaction } from './lib/sqliteDb';
import { shopOfUser, userStore } from './repos';
import type { Payments } from './payments';

export type AppConfig = {
  db: DatabaseSync; jwtSecret: string; payments: Payments; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void;
  resolve?: ShopConfig['resolve']; fetchImpl?: ShopConfig['fetchImpl']; rate?: { global?: number; checkout?: number };
};

const money = (max = 100_000_000) => v.number({ int: true, min: 0, max });
const shopBody = v.object({ code: v.string({ pattern: /^[A-Z][A-Z0-9]{1,7}$/ }), name: v.string({ max: 100 }), allowedOrigins: v.array(v.string({ max: 200 }), { max: 10 }).default([]), stripeWebhookSecret: v.string({ max: 200 }).optional(), shippingFlat: money(100_000).default(0), shippingRemoteExtra: money(100_000).default(0), freeShippingOver: money().optional() });
const userBody = v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), shopId: v.string({ max: 64 }).optional(), role: v.enum(['admin', 'member'] as const).default('member') });
const productBody = v.object({ title: v.string({ max: 200 }), description: v.string({ min: 0, max: 5000 }).default(''), variants: v.array(v.object({ sku: v.string({ max: 40, pattern: /^[A-Za-z0-9._-]+$/ }), label: v.string({ min: 0, max: 100 }).default(''), price: v.number({ int: true, min: 1, max: 100_000_000 }), taxRate: v.number({ int: true, min: 8, max: 10 }).default(10), stock: money().default(0) }), { min: 1, max: 100 }) });
const variantPatch = v.object({ price: v.number({ int: true, min: 1, max: 100_000_000 }).optional(), stock: money().optional(), active: v.boolean().optional() });
const couponBody = v.object({ code: v.string({ max: 40, pattern: /^[A-Za-z0-9_-]+$/ }), kind: v.enum(['percent', 'fixed'] as const), value: v.number({ int: true, min: 1, max: 100_000_000 }), minSubtotal: money().default(0), maxUses: v.number({ int: true, min: 1 }).optional(), expiresAt: v.string({ max: 40 }).optional() });
const itemsSchema = v.array(v.object({ sku: v.string({ max: 40 }), qty: v.number({ int: true, min: 1, max: 99 }) }), { min: 1, max: 50 });
const customerSchema = v.object({ email: v.string({ max: 254 }), name: v.string({ max: 100 }), phone: v.string({ max: 30 }), postalCode: v.string({ max: 10 }), prefecture: v.string({ max: 10 }), address: v.string({ max: 200 }) });
const checkoutBody = v.object({ items: itemsSchema, couponCode: v.string({ max: 40 }).optional(), customer: customerSchema, successUrl: v.string({ max: 500 }), cancelUrl: v.string({ max: 500 }) });
const quoteBody = v.object({ items: itemsSchema, couponCode: v.string({ max: 40 }).optional(), prefecture: v.string({ max: 10 }) });
const endpointBody = v.object({ url: v.string({ max: 500 }) });

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'ec-saas', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const shop = createShop({ db, payments: cfg.payments, now, resolve: cfg.resolve, fetchImpl: cfg.fetchImpl });
  const idem = sqliteIdempotency(db, { now: () => now().getTime() });
  const app = createApp({ onError: (e) => console.error(e) });

  // ストアフロント(/store/<公開キー>/...)は店舗ごとに許可するオリジンが違う。管理 API(/api)は CORS を許可しない
  const originsOf = (key: string): string[] => {
    const r = db.prepare("SELECT allowed_origins AS o FROM shops WHERE public_key = ? AND status = 'active'").get(key) as { o: string } | undefined;
    return r ? (JSON.parse(r.o) as string[]) : [];
  };
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: (origin, c) => { const m = /^\/store\/([^/]+)\//.exec(c.url.pathname); return !!m && originsOf(decodeURIComponent(m[1]!)).includes(origin); }, headers: ['content-type', 'idempotency-key'] }));
  app.use(bodyLimit(1_000_000));
  app.use(rateLimit({ limit: cfg.rate?.global ?? 1200, windowMs: 60_000 }));
  app.use(onPath('/store', rateLimit({ limit: cfg.rate?.checkout ?? 120, windowMs: 60_000 })));
  app.use(async (c, next) => {
    if (!c.url.pathname.startsWith('/api/') || c.url.pathname === '/api/auth/login') return next();
    return auth.authenticate()(c, async () => {
      const u = c.state.user as { id: string; role: 'admin' | 'member' };
      c.state.me = { id: Number(u.id), role: u.role, shopId: u.role === 'admin' ? null : shopOfUser(db, Number(u.id)) };
      return next();
    });
  });
  auth.register(app, '/api/auth');

  type H = (c: Ctx) => Response | Promise<Response>;
  const guard = (fn: H): H => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      if (e instanceof ShopError) {
        const status = { not_found: 404, invalid: 422, conflict: 409, out_of_stock: 409, coupon_invalid: 422, payment_failed: 502, bad_signature: 400 }[e.code];
        throw new HttpError(status, e.message, e.code, e.details);
      }
      if (e instanceof IdempotencyConflictError) throw new HttpError(422, '同じ Idempotency-Key が別の内容で使われています', 'idempotency_conflict');
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)), patch: (p: string, f: H) => app.patch(p, guard(f)), delete: (p: string, f: H) => app.delete(p, guard(f)) };
  const me = (c: Ctx) => c.state.me as { id: number; role: 'admin' | 'member'; shopId: string | null };
  const needOperator = (c: Ctx) => { if (me(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden'); };
  /** 店舗スタッフの店舗 ID。所属が無ければ 403。必ずここで決め、リクエストの値は使わない。 */
  const shopId = (c: Ctx): string => { const s = me(c).shopId; if (!s) throw new HttpError(403, '店舗に所属していません', 'forbidden'); return s; };
  const actor = (c: Ctx) => `user:${me(c).id}`;

  // ---- 運営
  R.post('/api/shops', async (c) => {
    needOperator(c);
    const b = parseOrThrow(shopBody, await readJson(c.req));
    if (b.allowedOrigins.some((o) => !/^https?:\/\/[^/\s]+$/.test(o))) throw new HttpError(422, 'allowedOrigins はオリジン(https://example.com の形式)で指定してください', 'validation');
    const id = crypto.randomUUID(), publicKey = `pk_${randomBytes(18).toString('base64url')}`;
    try {
      db.prepare('INSERT INTO shops (id, code, name, public_key, allowed_origins, stripe_webhook_secret, shipping_flat, shipping_remote_extra, free_shipping_over) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, b.code, b.name, publicKey, JSON.stringify(b.allowedOrigins), b.stripeWebhookSecret ?? null, b.shippingFlat, b.shippingRemoteExtra, b.freeShippingOver ?? null);
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) throw new HttpError(409, 'この店舗コードは既に使われています', 'conflict');
      throw e;
    }
    return json({ shop: { id, code: b.code, publicKey } }, { status: 201 });
  });
  R.post('/api/users', async (c) => {
    needOperator(c);
    const b = parseOrThrow(userBody, await readJson(c.req));
    if (b.role === 'member' && !b.shopId) throw new HttpError(422, '店舗スタッフには shopId が必要です', 'validation');
    if (b.shopId && !db.prepare('SELECT 1 FROM shops WHERE id = ?').get(b.shopId)) throw new HttpError(422, '店舗が見つかりません', 'validation');
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role, b.role === 'admin' ? undefined : b.shopId);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });

  // ---- ストアフロント(認証なし。店舗の公開キーで識別する)
  R.get('/store/:key/products', (c) => {
    const s = shop.shopByKey(c.params.key!);
    const rows = db.prepare(`SELECT p.id AS productId, p.title, p.description, v.sku, v.label, v.price, v.tax_rate AS taxRate, v.stock > 0 AS inStock FROM products p JOIN variants v ON v.product_id = p.id
      WHERE p.shop_id = ? AND p.active = 1 AND v.active = 1 ORDER BY p.title, v.sku LIMIT 500`).all(s.id);
    return json({ products: rows }, { headers: { 'cache-control': 'public, max-age=30' } }); // 在庫数そのものは公開しない(有無だけ)
  });
  R.post('/store/:key/quote', async (c) => json({ quote: shop.quote(c.params.key!, parseOrThrow(quoteBody, await readJson(c.req))) }));
  R.post('/store/:key/checkout', async (c) => {
    const s = shop.shopByKey(c.params.key!);
    const b = parseOrThrow(checkoutBody, await readJson(c.req));
    const key = c.req.headers.get('idempotency-key');
    if (!key || key.length < 16) throw new HttpError(422, 'Idempotency-Key ヘッダー(16 文字以上のランダムな値)が必要です', 'validation');
    // 決済後の戻り先は、店舗が登録したオリジンに限る(任意のサイトへ誘導するオープンリダイレクトを防ぐ)
    const origins = originsOf(c.params.key!);
    for (const u of [b.successUrl, b.cancelUrl]) {
      let origin = '';
      try { origin = new URL(u).origin; } catch { /* 下で拒否 */ }
      if (!origins.includes(origin)) throw new HttpError(422, '戻り先 URL が許可されていません', 'validation');
    }
    // キーは匿名のクライアントが決めるため、メールアドレスを scope に含めて他人の結果を受け取れないようにする
    const r = idem.run(`${s.id}:${b.customer.email.trim().toLowerCase()}`, key, JSON.stringify(b), () => shop.createOrder(c.params.key!, b));
    const checkoutUrl = await shop.ensureCheckout(r.value.id, { successUrl: b.successUrl, cancelUrl: b.cancelUrl });
    return json({ order: r.value, checkoutUrl }, { status: 201, headers: r.replayed ? { 'idempotent-replayed': 'true' } : {} });
  });

  // ---- 決済事業者からの通知(署名は店舗ごとの秘密鍵で検証。本文は加工前の文字列のまま)
  R.post('/webhooks/stripe/:key', async (c) => {
    const raw = await c.req.text();
    if (raw.length > 500_000) throw new HttpError(413, '大きすぎます', 'payload_too_large');
    return json(await shop.handleStripe(c.params.key!, raw, c.req.headers.get('stripe-signature')));
  });

  // ---- 店舗スタッフ: 商品・クーポン
  R.post('/api/products', async (c) => {
    const sid = shopId(c);
    const b = parseOrThrow(productBody, await readJson(c.req));
    const id = crypto.randomUUID();
    try {
      transaction(db, () => {
        db.prepare('INSERT INTO products (id, shop_id, title, description) VALUES (?, ?, ?, ?)').run(id, sid, b.title, b.description);
        for (const x of b.variants) db.prepare('INSERT INTO variants (id, shop_id, product_id, sku, label, price, tax_rate, stock) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(crypto.randomUUID(), sid, id, x.sku, x.label, x.price, x.taxRate, x.stock);
      });
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) throw new HttpError(409, 'この SKU は既に使われています', 'conflict');
      if (/CHECK/.test((e as Error).message)) throw new HttpError(422, '税率は 8 または 10 です', 'validation');
      throw e;
    }
    return json({ id }, { status: 201 });
  });
  R.get('/api/products', (c) => json({ products: db.prepare('SELECT p.id AS productId, p.title, p.active, v.id AS variantId, v.sku, v.price, v.tax_rate AS taxRate, v.stock, v.active AS variantActive FROM products p JOIN variants v ON v.product_id = p.id WHERE p.shop_id = ? ORDER BY p.title, v.sku').all(shopId(c)) }));
  R.patch('/api/variants/:id', async (c) => {
    const b = parseOrThrow(variantPatch, await readJson(c.req));
    const sets = Object.entries({ price: b.price, stock: b.stock, active: b.active === undefined ? undefined : b.active ? 1 : 0 }).filter(([, x]) => x !== undefined);
    if (sets.length === 0) throw new HttpError(422, '変更する項目がありません', 'validation');
    if (db.prepare(`UPDATE variants SET ${sets.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ? AND shop_id = ?`).run(...sets.map(([, x]) => x as number), c.params.id!, shopId(c)).changes === 0) throw new HttpError(404, '商品が見つかりません', 'not_found');
    return json({ ok: true });
  });
  R.post('/api/coupons', async (c) => {
    const b = parseOrThrow(couponBody, await readJson(c.req));
    if (b.kind === 'percent' && b.value > 100) throw new HttpError(422, '割引率は 100 以下です', 'validation');
    if (b.expiresAt && Number.isNaN(Date.parse(b.expiresAt))) throw new HttpError(422, 'expiresAt は日時で指定してください', 'validation');
    try {
      db.prepare('INSERT INTO coupons (id, shop_id, code, kind, value, min_subtotal, max_uses, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(crypto.randomUUID(), shopId(c), b.code.toUpperCase(), b.kind, b.value, b.minSubtotal, b.maxUses ?? null, b.expiresAt ? new Date(b.expiresAt).toISOString() : null);
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) throw new HttpError(409, 'このクーポンコードは既に使われています', 'conflict');
      throw e;
    }
    return json({ ok: true }, { status: 201 });
  });
  R.get('/api/coupons', (c) => json({ coupons: db.prepare('SELECT code, kind, value, min_subtotal AS minSubtotal, max_uses AS maxUses, used, expires_at AS expiresAt, active FROM coupons WHERE shop_id = ? ORDER BY code').all(shopId(c)) }));

  // ---- 店舗スタッフ: 注文
  R.get('/api/orders', (c) => {
    const status = c.url.searchParams.get('status');
    const limit = Math.min(200, Math.max(1, Number(c.url.searchParams.get('limit') ?? 50) || 50));
    const offset = Math.max(0, Number(c.url.searchParams.get('offset') ?? 0) || 0);
    return json({ orders: db.prepare(`SELECT id, number, status, email, total, created_at AS createdAt FROM orders WHERE shop_id = ?${status ? ' AND status = ?' : ''} ORDER BY created_at DESC, number DESC LIMIT ? OFFSET ?`).all(shopId(c), ...(status ? [status] : []), limit, offset) });
  });
  R.get('/api/orders/:id', (c) => {
    const o = shop.load(shopId(c), c.params.id!);
    const full = db.prepare('SELECT * FROM orders WHERE id = ?').get(o.id) as Record<string, unknown> & { by_rate: string };
    const lines = db.prepare('SELECT sku, title, unit_price AS unitPrice, tax_rate AS taxRate, qty, amount, discounted FROM order_lines WHERE order_id = ? ORDER BY sku').all(o.id);
    return json({ order: { id: full.id, number: full.number, status: full.status, email: full.email, name: full.name, phone: full.phone, postalCode: full.postal_code, prefecture: full.prefecture, address: full.address, subtotal: full.subtotal, discount: full.discount, shipping: full.shipping, total: full.total, taxTotal: full.tax_total, byRate: JSON.parse(full.by_rate), couponCode: full.coupon_code, trackingNo: full.tracking_no, createdAt: full.created_at, paidAt: full.paid_at, lines } });
  });
  for (const ev of ['ship', 'deliver', 'cancel'] as const) {
    R.post(`/api/orders/:id/${ev}`, async (c) => {
      const body = ev === 'ship' ? parseOrThrow(v.object({ trackingNo: v.string({ max: 40, pattern: /^[A-Za-z0-9-]+$/ }) }), await readJson(c.req)) : {};
      return json({ order: shop.transition(shopId(c), actor(c), c.params.id!, ev, body) });
    });
  }
  R.post('/api/orders/:id/refund', async (c) => json({ order: await shop.refund(shopId(c), actor(c), c.params.id!) }));
  R.get('/api/payment-issues', (c) => json({ issues: db.prepare('SELECT order_id AS orderId, kind, detail, created_at AS createdAt FROM payment_issues WHERE shop_id = ? ORDER BY id DESC LIMIT 200').all(shopId(c)) }));

  // ---- 店舗スタッフ: Webhook の宛先と配信状況
  R.post('/api/webhook-endpoints', async (c) => {
    const b = parseOrThrow(endpointBody, await readJson(c.req));
    // 宛先は https の公開アドレスのみ。登録時に DNS の解決結果も確認する(送信直前にも再度確認する)
    if (!isPublicHttpsUrl(b.url) || (cfg.resolve && !(await resolvesToPublic(b.url, cfg.resolve)).ok)) throw new HttpError(422, 'Webhook の宛先は、公開されている https の URL にしてください', 'validation');
    const id = crypto.randomUUID(), secret = `whsec_${randomBytes(24).toString('base64url')}`;
    db.prepare('INSERT INTO webhook_endpoints (id, shop_id, url, secret, created_at) VALUES (?, ?, ?, ?, ?)').run(id, shopId(c), b.url, secret, now().toISOString());
    return json({ endpoint: { id, url: b.url, secret } }, { status: 201, headers: { 'cache-control': 'no-store' } }); // 秘密鍵が見えるのはこの応答だけ
  });
  R.get('/api/webhook-endpoints', (c) => json({ endpoints: db.prepare('SELECT id, url, active, created_at AS createdAt FROM webhook_endpoints WHERE shop_id = ? ORDER BY created_at').all(shopId(c)) }));
  R.delete('/api/webhook-endpoints/:id', (c) => {
    if (db.prepare('UPDATE webhook_endpoints SET active = 0 WHERE id = ? AND shop_id = ?').run(c.params.id!, shopId(c)).changes === 0) throw new HttpError(404, '宛先が見つかりません', 'not_found');
    return new Response(null, { status: 204 });
  });
  R.get('/api/webhook-deliveries', (c) => {
    const status = c.url.searchParams.get('status');
    return json({ deliveries: db.prepare(`SELECT id, endpoint_id AS endpointId, event_id AS eventId, event_type AS eventType, status, attempts, last_status AS lastStatus, last_error AS lastError, created_at AS createdAt FROM webhook_deliveries WHERE shop_id = ?${status ? ' AND status = ?' : ''} ORDER BY created_at DESC LIMIT 200`).all(shopId(c), ...(status ? [status] : [])) });
  });
  R.post('/api/webhook-deliveries/:id/retry', (c) => (shop.retryDelivery(shopId(c), c.params.id!), json({ ok: true })));

  return { app, users, shop };
}
