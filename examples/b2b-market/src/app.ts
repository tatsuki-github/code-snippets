import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, v } from './lib/validateInput';
import { IdempotencyConflictError, sqliteIdempotency } from './lib/sqliteIdempotency';
import { parseInvoiceNumber } from './lib/invoiceNumber';
import { normalizeCompanyName, normalizePayerName } from './lib/kana';
import { createBilling } from './billing';
import { createOrders, MarketError, type Actor, type Event } from './orders';
import { getOrg, orgOfUser, toOrg, userStore } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void; rate?: { global?: number } };

const orgBody = v.object({
  kind: v.enum(['brand', 'retailer', 'operator'] as const), name: v.string({ max: 100 }), payerKana: v.string({ max: 100 }).optional(), invoiceRegNo: v.string({ max: 20 }).optional(),
  creditLimit: v.number({ int: true, min: 0, max: 10_000_000_000 }).default(0), payMonthsAfter: v.number({ int: true, min: 0, max: 3 }).default(1), payDay: v.number({ int: true, min: 0, max: 28 }).default(0), commissionBp: v.number({ int: true, min: 0, max: 5000 }).default(0),
});
const userBody = v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), orgId: v.string({ max: 64 }), role: v.enum(['admin', 'member'] as const).default('member') });
const productBody = v.object({ sku: v.string({ max: 40, pattern: /^[A-Za-z0-9._-]+$/ }), name: v.string({ max: 200 }), price: v.number({ int: true, min: 1, max: 100_000_000 }), taxRate: v.number({ int: true, min: 8, max: 10 }).default(10), minLot: v.number({ int: true, min: 1, max: 100_000 }).default(1), stock: v.number({ int: true, min: 0, max: 100_000_000 }).default(0) });
const productPatch = v.object({ price: v.number({ int: true, min: 1, max: 100_000_000 }).optional(), stock: v.number({ int: true, min: 0, max: 100_000_000 }).optional(), active: v.boolean().optional(), minLot: v.number({ int: true, min: 1, max: 100_000 }).optional() });
const orderBody = v.object({ brandId: v.string({ max: 64 }), lines: v.array(v.object({ productId: v.string({ max: 64 }), qty: v.number({ int: true, min: 1, max: 100_000 }) }), { min: 1, max: 100 }) });
const monthBody = v.object({ month: v.string({ pattern: /^\d{4}-(0[1-9]|1[0-2])$/ }) });
const paymentBody = v.object({ amount: v.number({ int: true, min: 1 }), receivedOn: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }) });
const csvBody = v.object({ csv: v.string({ max: 2_000_000 }) });

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'b2b-market', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const orders = createOrders(db, now);
  const billing = createBilling(db, now);
  const idem = sqliteIdempotency(db, { now: () => now().getTime() });
  const app = createApp({ onError: (e) => console.error(e) });

  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(3_000_000));
  app.use(rateLimit({ limit: cfg.rate?.global ?? 1200, windowMs: 60_000 }));
  app.use(async (c, next) => {
    if (!c.url.pathname.startsWith('/api/') || c.url.pathname === '/api/auth/login') return next();
    return auth.authenticate()(c, async () => {
      const u = c.state.user as { id: string; role: 'admin' | 'member' };
      const org = orgOfUser(db, Number(u.id));
      if (!org || org.status !== 'active') throw new HttpError(403, '取引先に所属していないか、停止中です', 'forbidden');
      c.state.actor = { userId: Number(u.id), org, isOperator: org.kind === 'operator' } satisfies Actor;
      c.state.admin = u.role === 'admin' && org.kind === 'operator'; // 運営の管理者
      return next();
    });
  });
  auth.register(app, '/api/auth');

  type H = (c: Ctx) => Response | Promise<Response>;
  const guard = (fn: H): H => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      if (e instanceof MarketError) {
        const status = { not_found: 404, forbidden: 403, invalid: 422, conflict: 409, credit_exceeded: 422, out_of_stock: 409 }[e.code];
        throw new HttpError(status, e.message, e.code, e.details);
      }
      if (e instanceof IdempotencyConflictError) throw new HttpError(422, '同じ Idempotency-Key が別の内容で使われています', 'idempotency_conflict');
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)), patch: (p: string, f: H) => app.patch(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const needOperator = (c: Ctx) => { if (!c.state.admin) throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden'); };
  const needRole = (c: Ctx, kind: 'brand' | 'retailer') => { if (actor(c).org.kind !== kind) throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden'); };

  // ---- 運営: 組織・ユーザー
  R.post('/api/organizations', async (c) => {
    needOperator(c);
    const b = parseOrThrow(orgBody, await readJson(c.req));
    let reg: string | null = null;
    if (b.invoiceRegNo) {
      const p = parseInvoiceNumber(b.invoiceRegNo);
      if (!p.valid) throw new HttpError(422, '適格請求書発行事業者の登録番号(T + 13 桁)の形式が正しくありません', 'validation');
      reg = p.normalized;
    }
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO organizations (id, kind, name, name_key, payer_key, invoice_reg_no, credit_limit, pay_months_after, pay_day, commission_bp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, b.kind, b.name, normalizeCompanyName(b.name), b.payerKana ? normalizePayerName(b.payerKana) : null, reg, b.kind === 'retailer' ? b.creditLimit : 0, b.payMonthsAfter, b.payDay, b.kind === 'brand' ? b.commissionBp : 0);
    return json({ organization: toOrg(db.prepare('SELECT * FROM organizations WHERE id = ?').get(id) as never) }, { status: 201 });
  });
  R.post('/api/users', async (c) => {
    needOperator(c);
    const b = parseOrThrow(userBody, await readJson(c.req));
    const org = getOrg(db, b.orgId);
    if (!org) throw new HttpError(422, '取引先が見つかりません', 'validation');
    if (b.role === 'admin' && org.kind !== 'operator') throw new HttpError(422, '管理者になれるのは運営の組織だけです', 'validation');
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role, b.orgId);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });
  R.post('/api/organizations/:id/credit-limit', async (c) => {
    needOperator(c);
    const b = parseOrThrow(v.object({ creditLimit: v.number({ int: true, min: 0, max: 10_000_000_000 }) }), await readJson(c.req));
    if (db.prepare("UPDATE organizations SET credit_limit = ? WHERE id = ? AND kind = 'retailer'").run(b.creditLimit, c.params.id!).changes === 0) throw new HttpError(404, '小売店が見つかりません', 'not_found');
    return json({ ok: true });
  });

  // ---- 商品(ブランド)
  R.post('/api/products', async (c) => {
    needRole(c, 'brand');
    const b = parseOrThrow(productBody, await readJson(c.req));
    if (b.taxRate !== 8 && b.taxRate !== 10) throw new HttpError(422, '税率は 8 または 10 です', 'validation');
    const id = crypto.randomUUID();
    try {
      db.prepare('INSERT INTO products (id, brand_id, sku, name, price, tax_rate, min_lot, stock) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, actor(c).org.id, b.sku, b.name, b.price, b.taxRate, b.minLot, b.stock);
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) throw new HttpError(409, 'この SKU は既に登録されています', 'conflict');
      throw e;
    }
    return json({ id }, { status: 201 });
  });
  R.patch('/api/products/:id', async (c) => {
    needRole(c, 'brand');
    const b = parseOrThrow(productPatch, await readJson(c.req));
    const sets = Object.entries({ price: b.price, stock: b.stock, min_lot: b.minLot, active: b.active === undefined ? undefined : b.active ? 1 : 0 }).filter(([, x]) => x !== undefined);
    if (sets.length === 0) throw new HttpError(422, '変更する項目がありません', 'validation');
    const r = db.prepare(`UPDATE products SET ${sets.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ? AND brand_id = ?`).run(...sets.map(([, x]) => x as number), c.params.id!, actor(c).org.id);
    if (r.changes === 0) throw new HttpError(404, '商品が見つかりません', 'not_found');
    return json({ ok: true });
  });
  R.get('/api/products', (c) => {
    const a = actor(c);
    const brandId = a.org.kind === 'brand' ? a.org.id : c.url.searchParams.get('brandId');
    if (!brandId) throw new HttpError(422, 'brandId を指定してください', 'validation');
    const rows = db.prepare(`SELECT p.id, p.sku, p.name, p.price, p.tax_rate AS taxRate, p.min_lot AS minLot, p.stock, p.active FROM products p JOIN organizations b ON b.id = p.brand_id
      WHERE p.brand_id = ? AND b.status = 'active' ${a.org.kind === 'brand' ? '' : 'AND p.active = 1'} ORDER BY p.sku`).all(brandId);
    return json({ products: rows });
  });

  // ---- 注文
  R.post('/api/orders', async (c) => {
    needRole(c, 'retailer');
    const body = parseOrThrow(orderBody, await readJson(c.req));
    const key = c.req.headers.get('idempotency-key');
    if (!key) throw new HttpError(422, 'Idempotency-Key ヘッダーが必要です(通信の再試行で二重に注文しないため)', 'validation');
    const a = actor(c);
    // 注文の登録とキーの記録は同じトランザクション。通信の再送や再起動をまたいでも、同じ注文は 1 回しか作られない
    const result = idem.run(`${a.userId}`, key, JSON.stringify(body), () => orders.place(a, body));
    return json({ order: result.value }, { status: 201, headers: result.replayed ? { 'idempotent-replayed': 'true' } : {} });
  });
  R.get('/api/orders', (c) => json({ orders: orders.list(actor(c), c.url.searchParams.get('status') ?? undefined) }));
  R.get('/api/orders/:id', (c) => json({ order: orders.view(actor(c), c.params.id!) }));
  const EVENTS: Event[] = ['accept', 'reject', 'ship', 'deliver', 'cancel'];
  R.post('/api/orders/:id/:event', async (c) => {
    const event = c.params.event as Event;
    if (!EVENTS.includes(event)) throw new HttpError(404, 'リソースが見つかりません', 'not_found');
    const b = parseOrThrow(v.object({ trackingNo: v.string({ max: 40, pattern: /^[A-Za-z0-9-]+$/ }).optional() }), (await readJson(c.req).catch(() => ({}))) ?? {});
    return json({ order: orders.transition(actor(c), c.params.id!, event, b) });
  });
  R.get('/api/credit', (c) => {
    needRole(c, 'retailer');
    return json({ credit: orders.credit(actor(c).org) });
  });

  // ---- 請求・入金・支払い
  R.post('/api/billing/close', async (c) => {
    needOperator(c);
    return json(billing.closeMonth(actor(c).userId, parseOrThrow(monthBody, await readJson(c.req)).month), { status: 201 });
  });
  R.get('/api/invoices', (c) => json({ invoices: billing.listInvoices(actor(c).isOperator ? null : actor(c).org.kind === 'retailer' ? actor(c).org.id : '-') }));
  R.get('/api/invoices/:id', (c) => json({ invoice: billing.invoice(c.params.id!, actor(c).isOperator ? null : actor(c).org.id) }));
  R.post('/api/invoices/:id/payments', async (c) => {
    needOperator(c);
    const b = parseOrThrow(paymentBody, await readJson(c.req));
    billing.recordManual(actor(c).userId, c.params.id!, b.amount, b.receivedOn);
    return json({ invoice: billing.invoice(c.params.id!, null) }, { status: 201 });
  });
  R.post('/api/payments/import', async (c) => {
    needOperator(c);
    return json(billing.reconcile(actor(c).userId, parseOrThrow(csvBody, await readJson(c.req, 3_000_000)).csv));
  });
  R.post('/api/payouts/close', async (c) => {
    needOperator(c);
    return json(billing.closePayouts(actor(c).userId, parseOrThrow(monthBody, await readJson(c.req)).month), { status: 201 });
  });
  R.get('/api/payouts', (c) => json({ payouts: billing.listPayouts(actor(c).isOperator ? null : actor(c).org.kind === 'brand' ? actor(c).org.id : '-') }));

  return { app, users, orders, billing };
}
