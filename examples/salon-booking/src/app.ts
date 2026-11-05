import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { registerCrud } from './lib/crudResource';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, queryObject, v, type Infer } from './lib/validateInput';
import { serveStatic } from './lib/staticFiles';
import { createIdempotency, IdempotencyConflictError } from './lib/idempotency';
import { generateTotpSecret, otpauthUri, verifyTotp } from './lib/totp';
import { stringifyCsv } from './lib/csv';
import { summarizeInvoice, type TaxRate } from './lib/jpTax';
import { addDays } from './lib/jpHolidays';
import { fromJst, jstDateOf } from './lib/bookingSlots';
import { withActor } from './lib/sqliteDb';
import { cancelBooking, createBooking, getBookingPublic, listSlots, processRefund, verifyCancelToken, type BookingDeps, type Fetch } from './booking';
import { registerWebhooks, type WebhookConfig } from './webhooks';
import { customerRepo, menuRepo, ROLES, shopRepo, userStore, type Customer, type Menu, type Role, type Shop } from './repos';

export type AppConfig = {
  db: DatabaseSync;
  jwtSecret: string;
  publicUrl: string;
  stripe: { apiKey: string; webhookSecret: string; fetchImpl?: Fetch };
  line?: { channelSecret: string; token: string; fetchImpl?: WebhookConfig['lineFetch'] };
  invoiceRegNumber?: string; // 適格請求書発行事業者の登録番号（T + 13 桁）
  now?: () => Date;
  publicDir?: string;
  log?: (l: Record<string, unknown>) => void;
  rate?: { global?: number; publicApi?: number };
  holdMinutes?: number;
};

const money = v.number({ int: true, min: 0, max: 1_000_000 });
const hhmm = v.string({ pattern: /^([01]\d|2[0-3]):[0-5]\d$/ });
const customerCreate = v.object({ name: v.string({ max: 100 }), kana: v.string({ max: 100 }).default(''), phone: v.string({ max: 20 }), email: v.string({ email: true, max: 254 }).optional(), note: v.string({ max: 1000, min: 0 }).default('') });
const customerUpdate = v.object({ name: v.string({ max: 100 }).optional(), kana: v.string({ max: 100 }).optional(), phone: v.string({ max: 20 }).optional(), email: v.string({ email: true, max: 254 }).optional(), note: v.string({ max: 1000, min: 0 }).optional() });
const menuFields = { name: v.string({ max: 100 }), durationMin: v.number({ int: true, min: 10, max: 240 }), bufferMin: v.number({ int: true, min: 0, max: 60 }).default(0), priceYen: money, taxRate: v.number({ int: true, min: 8, max: 10 }).default(10), active: v.boolean().default(true) };
const menuCreate = v.object(menuFields);
const menuUpdate = v.object({ name: menuFields.name.optional(), durationMin: menuFields.durationMin.optional(), bufferMin: menuFields.bufferMin.optional(), priceYen: menuFields.priceYen.optional(), taxRate: menuFields.taxRate.optional(), active: v.boolean().optional() });
const shopFields = { name: v.string({ max: 100 }), openTime: hhmm, closeTime: hhmm, slotMinutes: v.number({ int: true, min: 10, max: 60 }).default(30), capacity: v.number({ int: true, min: 1, max: 20 }).default(1), closedWeekdays: v.array(v.number({ int: true, min: 0, max: 6 }), { max: 7 }).default([]), openOnHolidays: v.boolean().default(true), minLeadMinutes: v.number({ int: true, min: 0, max: 7 * 24 * 60 }).default(60) };
const shopCreate = v.object(shopFields);
const shopUpdate = v.object({ name: shopFields.name.optional(), openTime: hhmm.optional(), closeTime: hhmm.optional(), slotMinutes: shopFields.slotMinutes.optional(), capacity: shopFields.capacity.optional(), closedWeekdays: shopFields.closedWeekdays.optional(), openOnHolidays: v.boolean().optional(), minLeadMinutes: shopFields.minLeadMinutes.optional() });

const forbidden = () => new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
const userOf = (c: Ctx) => c.state.user as { id: string; email: string; role: Role };
const need = (c: Ctx, ...roles: Role[]) => { if (!roles.includes(userOf(c).role)) throw forbidden(); };
const actorOf = (c: Ctx) => `user:${userOf(c).id}`;

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const deps: BookingDeps = { db, now, secret: cfg.jwtSecret, publicUrl: cfg.publicUrl, stripe: { apiKey: cfg.stripe.apiKey, fetchImpl: cfg.stripe.fetchImpl }, holdMinutes: cfg.holdMinutes };

  const totpRow = (userId: string) => db.prepare('SELECT secret, enabled, last_counter FROM user_totp WHERE user_id = ?').get(Number(userId)) as { secret: string; enabled: number; last_counter: number } | undefined;
  const auth = createAuth({
    users, jwtSecret: cfg.jwtSecret, issuer: 'salon-booking', allowRegistration: false, now: () => now().getTime(),
    secondFactor: {
      required: (u) => totpRow(u.id)?.enabled === 1,
      verify: async (u, code) => {
        const row = totpRow(u.id);
        const counter = row ? await verifyTotp(row.secret, code, { window: 1, now: now().getTime() }) : null;
        if (counter === null || counter <= row!.last_counter) return false; // 同じコードの再利用（リプレイ）を拒否
        db.prepare('UPDATE user_totp SET last_counter = ? WHERE user_id = ?').run(counter, Number(u.id));
        return true;
      },
    },
  });

  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true, csp: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(1_000_000));
  app.use(rateLimit({ limit: cfg.rate?.global ?? 600, windowMs: 60_000 }));
  const publicLimiter = rateLimit({ limit: cfg.rate?.publicApi ?? 60, windowMs: 60_000 }); // 予約サイトの公開 API は IP ごとに厳しめ
  app.use((c, next) => (c.url.pathname.startsWith('/api/public/') ? publicLimiter(c, next) : next()));
  app.use(serveStatic(cfg.publicDir ?? 'dist/public'));
  app.use(async (c, next) => {
    const p = c.url.pathname;
    const open = p.startsWith('/api/public/') || p.startsWith('/api/webhooks/') || p === '/api/auth/login';
    return p.startsWith('/api/') && !open ? auth.authenticate()(c, next) : next();
  });

  app.get('/healthz', () => { db.prepare('SELECT 1').get(); return json({ status: 'ok' }); });
  auth.register(app, '/api/auth');

  // ---- 二要素認証（TOTP）
  app.get('/api/auth/me', (c) => json({ user: { ...userOf(c), twoFactorEnabled: totpRow(userOf(c).id)?.enabled === 1 } }));
  app.post('/api/auth/2fa/setup', (c) => {
    const u = userOf(c);
    if (totpRow(u.id)?.enabled === 1) throw new HttpError(409, '既に有効です', 'already_enabled');
    const secret = generateTotpSecret();
    db.prepare('INSERT INTO user_totp (user_id, secret) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET secret = excluded.secret, enabled = 0, last_counter = 0').run(Number(u.id), secret);
    return json({ secret, otpauthUri: otpauthUri({ secret, account: u.email, issuer: '予約管理' }) });
  });
  app.post('/api/auth/2fa/enable', async (c) => {
    const { code } = parseOrThrow(v.object({ code: v.string({ pattern: /^\d{6}$/ }) }), await readJson(c.req));
    const row = totpRow(userOf(c).id);
    const counter = row ? await verifyTotp(row.secret, code, { window: 1, now: now().getTime() }) : null;
    if (!row || counter === null) throw new HttpError(422, '確認コードが正しくありません', 'invalid_code');
    db.prepare('UPDATE user_totp SET enabled = 1, last_counter = ? WHERE user_id = ?').run(counter, Number(userOf(c).id));
    return json({ twoFactorEnabled: true });
  });

  // ---- スタッフ管理（オーナーのみ）
  app.get('/api/staff', (c) => { need(c, 'owner'); return json({ items: users.list() }); });
  app.post('/api/staff', async (c) => {
    need(c, 'owner');
    const b = parseOrThrow(v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(ROLES) }), await readJson(c.req));
    const created = users.createWithRole(b.email.normalize('NFKC').trim().toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは既に使われています', 'email_taken');
    return json({ id: created.id, email: created.email, role: created.role }, { status: 201 });
  });
  app.patch('/api/staff/:id', async (c) => {
    need(c, 'owner');
    const { status } = parseOrThrow(v.object({ status: v.enum(['active', 'suspended'] as const) }), await readJson(c.req));
    if (c.params.id === userOf(c).id) throw new HttpError(409, '自分自身は停止できません', 'invalid_operation');
    if (!users.setStatus(c.params.id!, status)) throw new HttpError(404, '見つかりません', 'not_found');
    return json({ id: c.params.id, status });
  });

  // ---- マスタ・顧客（CRUD）。書き込み権限: 顧客=全員、削除=オーナー/マネージャー、メニュー・店舗=オーナー/マネージャー
  type Act = 'list' | 'read' | 'create' | 'update' | 'delete';
  const gate = (writeRoles: Role[]) => (c: Ctx, a: Act) => { if (a !== 'list' && a !== 'read') need(c, ...writeRoles); };
  registerCrud<Customer, Infer<typeof customerCreate> & { email: string | null }, Infer<typeof customerUpdate>>(app, '/api/customers', {
    repo: customerRepo(db), createSchema: customerCreate as never, updateSchema: customerUpdate, sortable: ['name', 'kana', 'phone'], filterable: ['q'],
    authorize: (c, a) => { if (a === 'delete') need(c, 'owner', 'manager'); },
  });
  registerCrud<Menu, Infer<typeof menuCreate>, Infer<typeof menuUpdate>>(app, '/api/menus', { repo: menuRepo(db), createSchema: menuCreate, updateSchema: menuUpdate, sortable: ['name', 'priceYen'], authorize: gate(['owner', 'manager']) });
  registerCrud<Shop, Infer<typeof shopCreate>, Infer<typeof shopUpdate>>(app, '/api/shops', { repo: shopRepo(db), createSchema: shopCreate, updateSchema: shopUpdate, sortable: ['name'], authorize: gate(['owner']) });

  // ---- 予約（管理画面）
  const bookingSelect = `SELECT b.id, b.code, b.status, b.starts_at AS startsAt, b.ends_at AS endsAt, b.price_yen AS priceYen, b.refund_status AS refundStatus, b.cancelled_reason AS cancelledReason, b.version,
    s.name AS shopName, m.name AS menuName, c.id AS customerId, c.name AS customerName, c.phone AS customerPhone
    FROM bookings b JOIN shops s ON s.id = b.shop_id JOIN menus m ON m.id = b.menu_id JOIN customers c ON c.id = b.customer_id`;
  const dayRange = (from?: string, to?: string) => ({ from: from ? fromJst(from, '00:00').toISOString() : '0000', to: to ? fromJst(addDays(to, 1), '00:00').toISOString() : '9999' });
  app.get('/api/bookings', (c) => {
    need(c, 'owner', 'manager', 'staff');
    const q = parseOrThrow(v.object({
      from: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }).optional(), to: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }).optional(),
      status: v.enum(['pending_payment', 'confirmed', 'cancelled', 'completed', 'no_show'] as const).optional(), shopId: v.number({ int: true, min: 1, coerce: true }).optional(), q: v.string({ max: 50 }).optional(),
      sort: v.enum(['startsAt', '-startsAt'] as const).default('startsAt'), limit: v.number({ int: true, min: 1, max: 100, coerce: true }).default(20), offset: v.number({ int: true, min: 0, coerce: true }).default(0),
    }), queryObject(c.url));
    const r = dayRange(q.from, q.to);
    const like = q.q ? `%${q.q.replace(/[\\%_]/g, (x) => `\\${x}`)}%` : null;
    const where = `WHERE b.starts_at >= :from AND b.starts_at < :to AND (:status IS NULL OR b.status = :status) AND (:shop IS NULL OR b.shop_id = :shop)
      AND (:like IS NULL OR c.name LIKE :like ESCAPE '\\' OR c.kana LIKE :like ESCAPE '\\' OR c.phone LIKE :like ESCAPE '\\' OR b.code = :code)`;
    const args = { from: r.from, to: r.to, status: q.status ?? null, shop: q.shopId ?? null, like, code: (q.q ?? '').toUpperCase() };
    const total = (db.prepare(`SELECT count(*) AS n FROM bookings b JOIN customers c ON c.id = b.customer_id ${where}`).get(args) as { n: number }).n;
    const items = db.prepare(`${bookingSelect} ${where} ORDER BY b.starts_at ${q.sort === '-startsAt' ? 'DESC' : 'ASC'}, b.id LIMIT :limit OFFSET :offset`).all({ ...args, limit: q.limit, offset: q.offset });
    return json({ items, total, limit: q.limit, offset: q.offset });
  });
  const bookingById = (id: string) => {
    const r = db.prepare(`${bookingSelect} WHERE b.id = ?`).get(Number(id)) as Record<string, unknown> | undefined;
    if (!r) throw new HttpError(404, '見つかりません', 'not_found');
    return r as { id: number; code: string; status: string; startsAt: string; priceYen: number; version: number; refundStatus: string } & Record<string, unknown>;
  };
  app.get('/api/bookings/:id', (c) => json(bookingById(c.params.id!)));
  app.patch('/api/bookings/:id/status', async (c) => {
    const b = parseOrThrow(v.object({ status: v.enum(['completed', 'no_show'] as const), version: v.number({ int: true, min: 1 }) }), await readJson(c.req));
    const cur = bookingById(c.params.id!);
    if (cur.status !== 'confirmed') throw new HttpError(409, '確定済みの予約のみ変更できます', 'invalid_state');
    if (new Date(cur.startsAt).getTime() > now().getTime()) throw new HttpError(409, '来店前の予約は完了にできません', 'too_early');
    const r = withActor(db, actorOf(c), () => db.prepare('UPDATE bookings SET status = ?, version = version + 1 WHERE id = ? AND version = ? AND status = \'confirmed\'').run(b.status, cur.id, b.version));
    if (r.changes === 0) throw new HttpError(409, '他のユーザーが先に更新しました。最新の内容を取得してやり直してください', 'version_conflict', { current: bookingById(c.params.id!) });
    return json(bookingById(c.params.id!));
  });
  app.post('/api/bookings/:id/cancel', async (c) => {
    need(c, 'owner', 'manager');
    const b = parseOrThrow(v.object({ refund: v.boolean().default(true), reason: v.string({ max: 200 }).default('staff_cancelled') }), await readJson(c.req));
    await cancelBooking(deps, bookingById(c.params.id!).code, { type: 'staff', actor: actorOf(c), refund: b.refund }, b.reason);
    return json(bookingById(c.params.id!));
  });
  app.post('/api/bookings/:id/retry-refund', async (c) => {
    need(c, 'owner', 'manager');
    const cur = bookingById(c.params.id!);
    if (cur.refundStatus !== 'failed' && cur.refundStatus !== 'requested') throw new HttpError(409, '返金待ちの予約ではありません', 'invalid_state');
    await processRefund(deps, cur.id);
    return json(bookingById(c.params.id!));
  });
  /** 領収書の記載内容（税込金額から税率別に内訳を計算）。登録番号は設定されている場合のみ。 */
  app.get('/api/bookings/:id/receipt', (c) => {
    const b = bookingById(c.params.id!);
    if (b.status !== 'completed') throw new HttpError(409, '来店完了の予約のみ発行できます', 'invalid_state');
    const full = db.prepare('SELECT tax_rate FROM bookings WHERE id = ?').get(b.id) as { tax_rate: number };
    const s = summarizeInvoice([{ amount: b.priceYen, rate: full.tax_rate as TaxRate }], { priceMode: 'inclusive', rounding: 'floor' });
    return json({ number: `R-${b.code}`, issuedOn: jstDateOf(now()), shopName: b.shopName, menuName: b.menuName, customerName: b.customerName, total: s.total, byRate: s.byRate, registrationNumber: cfg.invoiceRegNumber ?? null });
  });

  // ---- 売上（来店完了ベース）
  type SaleRow = { date: string; code: string; customer: string; menu: string; taxRate: number; total: number; tax: number };
  function salesRows(from: string, to: string): SaleRow[] {
    const r = dayRange(from, to);
    const rows = db.prepare(`SELECT b.starts_at, b.code, b.price_yen, b.tax_rate, c.name AS customer, m.name AS menu FROM bookings b JOIN customers c ON c.id = b.customer_id JOIN menus m ON m.id = b.menu_id
      WHERE b.status = 'completed' AND b.starts_at >= ? AND b.starts_at < ? ORDER BY b.starts_at, b.id`).all(r.from, r.to) as { starts_at: string; code: string; price_yen: number; tax_rate: number; customer: string; menu: string }[];
    // 消費税は領収書 1 枚（予約 1 件）ごとに端数処理し、合計する（領収書の記載と月次集計が一致する）
    return rows.map((x) => ({ date: jstDateOf(new Date(x.starts_at)), code: x.code, customer: x.customer, menu: x.menu, taxRate: x.tax_rate, total: x.price_yen, tax: summarizeInvoice([{ amount: x.price_yen, rate: x.tax_rate as TaxRate }], { priceMode: 'inclusive', rounding: 'floor' }).tax }));
  }
  const salesQuery = v.object({ from: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }), to: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }) });
  app.get('/api/reports/sales', (c) => {
    need(c, 'owner', 'manager');
    const q = parseOrThrow(salesQuery, queryObject(c.url));
    const rows = salesRows(q.from, q.to);
    const byDay = new Map<string, { date: string; count: number; total: number; tax: number }>();
    for (const r of rows) { const d = byDay.get(r.date) ?? { date: r.date, count: 0, total: 0, tax: 0 }; d.count++; d.total += r.total; d.tax += r.tax; byDay.set(r.date, d); }
    const byRate = [10, 8].map((rate) => ({ rate, total: rows.filter((r) => r.taxRate === rate).reduce((a, r) => a + r.total, 0), tax: rows.filter((r) => r.taxRate === rate).reduce((a, r) => a + r.tax, 0) }));
    return json({ days: [...byDay.values()], byRate, count: rows.length, total: rows.reduce((a, r) => a + r.total, 0), tax: rows.reduce((a, r) => a + r.tax, 0) });
  });
  app.get('/api/reports/sales.csv', (c) => {
    need(c, 'owner', 'manager');
    const q = parseOrThrow(salesQuery, queryObject(c.url));
    const rows: unknown[][] = [['日付', '予約番号', '顧客名', 'メニュー', '税率', '税込金額', 'うち消費税']];
    for (const r of salesRows(q.from, q.to)) rows.push([r.date, r.code, r.customer, r.menu, `${r.taxRate}%`, r.total, r.tax]);
    return new Response(stringifyCsv(rows, { bom: true, guardFormulas: true }), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="sales-${q.from}_${q.to}.csv"` } });
  });

  app.get('/api/audit-log', (c) => {
    need(c, 'owner');
    const q = parseOrThrow(v.object({ table: v.string({ pattern: /^[a-z_]+$/ }).optional(), rowId: v.string({ pattern: /^\d+$/ }).optional() }), queryObject(c.url));
    return json({ items: db.prepare('SELECT id, table_name AS tableName, row_id AS rowId, action, old_values AS oldValues, new_values AS newValues, actor, changed_at AS changedAt FROM audit_log WHERE (:t IS NULL OR table_name = :t) AND (:r IS NULL OR row_id = :r) ORDER BY id DESC LIMIT 100').all({ t: q.table ?? null, r: q.rowId ?? null }) });
  });
  app.get('/api/notifications', (c) => {
    need(c, 'owner', 'manager');
    return json({ items: db.prepare("SELECT id, booking_id AS bookingId, kind, status, attempts, send_at AS sendAt, channel, last_error AS lastError FROM notifications WHERE status IN ('failed','pending','sending') ORDER BY send_at LIMIT 100").all() });
  });

  // ---- 公開 API（予約サイト）
  app.get('/api/public/catalog', () => json({
    shops: (db.prepare('SELECT id, name, open_time, close_time, closed_weekdays FROM shops ORDER BY id').all() as { id: number; name: string; open_time: string; close_time: string; closed_weekdays: string }[]).map((s) => ({ id: s.id, name: s.name, openTime: s.open_time, closeTime: s.close_time, closedWeekdays: JSON.parse(s.closed_weekdays) })),
    menus: db.prepare('SELECT id, name, duration_min AS durationMin, price_yen AS priceYen FROM menus WHERE active = 1 ORDER BY id').all(),
  }));
  app.get('/api/public/slots', (c) => {
    const q = parseOrThrow(v.object({ shopId: v.number({ int: true, min: 1, coerce: true }), menuId: v.number({ int: true, min: 1, coerce: true }), date: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }) }), queryObject(c.url));
    try { fromJst(q.date, '00:00'); } catch { throw new HttpError(422, '日付が正しくありません', 'validation_error'); }
    return json({ date: q.date, slots: listSlots(deps, q.shopId, q.menuId, q.date) });
  });
  const idem = createIdempotency<Awaited<ReturnType<typeof createBooking>>>();
  const bookingBody = v.object({
    shopId: v.number({ int: true, min: 1 }), menuId: v.number({ int: true, min: 1 }), startsAt: v.string({ pattern: /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/ }),
    name: v.string({ max: 100 }), kana: v.string({ max: 100 }), phone: v.string({ max: 20 }), email: v.string({ email: true, max: 254 }).optional(),
  });
  app.post('/api/public/bookings', async (c) => {
    const key = c.req.headers.get('idempotency-key');
    if (!key || key.length > 128) throw new HttpError(400, 'Idempotency-Key ヘッダーが必要です', 'idempotency_key_required');
    const body = parseOrThrow(bookingBody, await readJson(c.req));
    try {
      const r = await idem.run(key, JSON.stringify(body), () => createBooking(deps, body));
      return json(r, { status: 201 });
    } catch (e) {
      if (e instanceof IdempotencyConflictError) throw new HttpError(422, '同じ Idempotency-Key で内容の異なるリクエストです', 'idempotency_conflict');
      throw e;
    }
  });
  const tokenQuery = async (c: Ctx, code: string, token: string | undefined | null) => { if (!token || !(await verifyCancelToken(deps, code, token))) throw new HttpError(404, '予約が見つかりません', 'not_found'); };
  app.get('/api/public/bookings/:code', async (c) => { await tokenQuery(c, c.params.code!, c.url.searchParams.get('token')); return json(getBookingPublic(deps, c.params.code!)); });
  app.post('/api/public/bookings/:code/cancel', async (c) => {
    const { token } = parseOrThrow(v.object({ token: v.string({ max: 2000 }) }), await readJson(c.req));
    await tokenQuery(c, c.params.code!, token);
    return json(await cancelBooking(deps, c.params.code!, { type: 'customer' }, 'customer_cancelled'));
  });

  registerWebhooks(app, deps, { stripeSecret: cfg.stripe.webhookSecret, lineSecret: cfg.line?.channelSecret, lineToken: cfg.line?.token, lineFetch: cfg.line?.fetchImpl });
  return { app, users, deps };
}
