import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readBytes, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, queryObject, v } from './lib/validateInput';
import { stringifyCsv } from './lib/csv';
import { createService, InvoiceError, MAX_FILE_BYTES, type Actor, type Extractor } from './service';
import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; extract: Extractor; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void; rate?: { global?: number; upload?: number } };

const userBody = v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'accounting', 'approver', 'clerk'] as const) });
const line = v.object({ description: v.string({ max: 200 }), amount: v.number({ int: true, min: -100_000_000, max: 100_000_000 }), taxRate: v.oneOf([8, 10] as const) });
const fieldsPatch = v.object({
  version: v.number({ int: true, min: 1 }),
  vendorName: v.string({ max: 200 }).optional(), registrationNo: v.string({ max: 30 }).optional(), invoiceNo: v.string({ max: 60 }).optional(),
  issueDate: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }).optional(), dueDate: v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ }).optional(),
  lines: v.array(line, { max: 200 }).optional(), total: v.number({ int: true, min: 0, max: 10_000_000_000 }).optional(),
});
const reason = v.object({ reason: v.string({ max: 500 }) });

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'invoice-inbox', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(db, { extract: cfg.extract, now });
  const app = createApp({ onError: (e) => console.error(e) });

  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(MAX_FILE_BYTES + 100_000));
  app.use(rateLimit({ limit: cfg.rate?.global ?? 1200, windowMs: 60_000 }));
  const uploadLimit = rateLimit({ limit: cfg.rate?.upload ?? 120, windowMs: 3600_000 }); // 取り込みとAI読み取りは費用がかかるので厳しめに
  app.use((c, next) => (c.req.method === 'POST' && /^\/api\/invoices(\/[^/]+\/extract)?$/.test(c.url.pathname) ? uploadLimit(c, next) : next()));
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
    try {
      return await fn(c);
    } catch (e) {
      if (e instanceof InvoiceError) {
        const status = { not_found: 404, forbidden: 403, invalid: 422, conflict: 409, duplicate_file: 409, duplicate_invoice: 409, extraction_failed: 502 }[e.code];
        throw new HttpError(status, e.message, e.code, e.details);
      }
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)), patch: (p: string, f: H) => app.patch(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;
  const id = (c: Ctx) => { const x = c.params.id!; if (!/^[0-9a-f-]{36}$/.test(x)) throw new HttpError(404, '請求書が見つかりません', 'not_found'); return x; };
  const out = (inv: ReturnType<typeof svc.get> | { id: string }) => json({ invoice: inv });

  R.post('/api/users', async (c) => {
    if (actor(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    const b = parseOrThrow(userBody, await readJson(c.req));
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });

  // 取り込み: 本文はファイルのバイト列そのもの(Content-Type はファイルの種類、ファイル名は X-File-Name)
  R.post('/api/invoices', async (c) => {
    const bytes = await readBytes(c.req, MAX_FILE_BYTES); // 上限を超えたら読み取りを打ち切って 413(巨大な本文をメモリに載せない)
    const name = decodeURIComponent(c.req.headers.get('x-file-name') ?? 'invoice');
    const r = svc.receive(actor(c), { bytes, name }, c.req.headers.get('idempotency-key') ?? undefined);
    return json(r, { status: 201 });
  });
  R.post('/api/invoices/:id/extract', async (c) => out(await svc.extract(actor(c), id(c)) as never));
  R.patch('/api/invoices/:id/fields', async (c) => {
    const { version, ...changes } = parseOrThrow(fieldsPatch, await readJson(c.req));
    return out(svc.correct(actor(c), id(c), version, changes as never) as never);
  });
  R.post('/api/invoices/:id/submit', (c) => json(svc.submit(actor(c), id(c))));
  R.post('/api/invoices/:id/approve', (c) => out(svc.approve(actor(c), id(c)) as never));
  R.post('/api/invoices/:id/reject', async (c) => out(svc.reject(actor(c), id(c), parseOrThrow(reason, await readJson(c.req)).reason) as never));
  R.post('/api/invoices/:id/schedule', async (c) => out(svc.schedule(actor(c), id(c), parseOrThrow(v.object({ payOn: v.string({ max: 10 }) }), await readJson(c.req)).payOn) as never));
  R.post('/api/invoices/:id/pay', (c) => out(svc.pay(actor(c), id(c)) as never));
  R.post('/api/invoices/:id/void', async (c) => json(svc.voidInvoice(actor(c), id(c), parseOrThrow(reason, await readJson(c.req)).reason)));

  R.get('/api/invoices', (c) => {
    const q = parseOrThrow(v.object({ status: v.string({ max: 30 }).optional(), vendor: v.string({ max: 200 }).optional(), limit: v.number({ int: true, min: 1, max: 200, coerce: true }).default(50), offset: v.number({ int: true, min: 0, coerce: true }).default(0) }), queryObject(c.url));
    return json(svc.list(q));
  });
  R.get('/api/invoices/:id', (c) => out(svc.get(id(c))));
  R.get('/api/invoices/:id/events', (c) => {
    if (!['admin', 'accounting', 'approver'].includes(actor(c).role)) throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    return json({ events: svc.history(id(c)) });
  });
  R.get('/api/invoices/:id/file', (c) => {
    const f = svc.file(id(c));
    return new Response(f.data as unknown as BodyInit, { headers: { 'content-type': f.mime, 'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'cache-control': 'private, no-store' } });
  });
  R.get('/api/reports/payables', (c) => {
    if (!['admin', 'accounting'].includes(actor(c).role)) throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    const month = c.url.searchParams.get('month') ?? '';
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new HttpError(422, 'month は YYYY-MM で指定してください', 'validation');
    const rows = svc.payables(month) as { vendorName: string; invoices: number; total: number }[];
    if (c.url.searchParams.get('format') === 'csv') {
      const body = stringifyCsv([['取引先', '件数', '金額'], ...rows.map((r) => [r.vendorName, r.invoices, r.total])], { bom: true, guardFormulas: true }); // 取引先名は外部から来る文字列なので、Excel で式として実行されないようにする
      return new Response(body, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="payables-${month}.csv"` } });
    }
    return json({ month, payables: rows });
  });
  // 参照用の表の再構築(運営のみ)
  R.post('/api/admin/rebuild-projections', (c) => {
    if (actor(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden');
    return json({ processed: svc.rebuild() });
  });
  return { app, users, svc };
}
