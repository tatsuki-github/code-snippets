import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readBytes, readJson, readJsonOptional, type Ctx } from './lib/httpApp';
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
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'einvoice-gateway', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, now: () => now().getTime() });
  const svc = createService(cfg.db, { now });
  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(1_200_000));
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

  // ---- ルート ----
  const date = v.date(); const id = (c: Ctx) => num(c);
  const endpoint = v.object({ scheme: v.string({ min: 1, max: 10 }), id: v.string({ min: 1, max: 40 }) });
  const line = v.object({ id: v.string({ min: 1, max: 20 }), name: v.string({ min: 1, max: 200 }), quantity: v.number({ min: 0, max: 1e9 }), unit: v.string({ min: 1, max: 5 }), unitPrice: v.number({ min: 0, max: 1e10 }), category: v.enum(['S', 'Z', 'E', 'G', 'O'] as const), rate: v.number({ int: true, min: 0, max: 100 }).optional() });
  const adj = v.object({ charge: v.boolean(), amount: v.number({ min: 0, max: 1e10 }), reason: v.string({ min: 1, max: 100 }).optional(), category: v.enum(['S', 'Z', 'E', 'G', 'O'] as const), rate: v.number({ int: true, min: 0, max: 100 }).optional() });
  const invoice = v.object({
    issueDate: date, dueDate: date.optional(), period: v.object({ start: date, end: date }).optional(), buyerReference: v.string({ min: 1, max: 100 }).optional(), note: v.string({ min: 1, max: 500 }).optional(),
    buyer: v.object({ name: v.string({ min: 1, max: 100 }), endpoint, taxId: v.string({ min: 1, max: 20 }).optional(), street: v.string({ min: 1, max: 100 }).optional(), city: v.string({ min: 1, max: 50 }).optional(), postalCode: v.string({ min: 1, max: 10 }).optional() }),
    lines: v.array(line, { min: 1, max: 500 }), adjustments: v.array(adj, { max: 50 }).optional(),
    payment: v.object({ code: v.string({ min: 1, max: 5 }), accountId: v.string({ min: 1, max: 40 }).optional(), accountName: v.string({ min: 1, max: 100 }).optional(), bankId: v.string({ min: 1, max: 20 }).optional() }).optional(),
  });
  R.put('/api/company', async (c) => json(svc.setCompany(actor(c), parseOrThrow(v.object({ name: v.string({ min: 1, max: 100 }), taxId: v.string({ min: 1, max: 20 }), endpoint: v.object({ scheme: v.enum(['0188', '0221'] as const), id: v.string({ min: 1, max: 40 }) }), street: v.string({ min: 1, max: 100 }).optional(), city: v.string({ min: 1, max: 50 }).optional(), postalCode: v.string({ min: 1, max: 10 }).optional() }), await readJson(c.req)))));
  R.post('/api/invoices/preview', async (c) => json(svc.preview(actor(c), parseOrThrow(invoice, await readJson(c.req)) as never)));
  R.post('/api/invoices', async (c) => {
    const key = c.req.headers.get('idempotency-key'); if (!key) throw new HttpError(422, 'Idempotency-Key ヘッダーが必要です', 'invalid');
    const r = svc.issue(actor(c), key, parseOrThrow(invoice, await readJson(c.req)) as never);
    return json(r.value, { status: r.replayed ? 200 : 201, headers: r.replayed ? { 'idempotent-replayed': 'true' } : {} });
  });
  R.get('/api/invoices', (c) => json({ items: svc.listOutbound(actor(c), { status: q(c, 'status') }) }));
  R.get('/api/invoices/:id', (c) => json(svc.getOutbound(actor(c), id(c))));
  const xmlRes = (body: string) => new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
  R.get('/api/invoices/:id/xml', (c) => xmlRes(svc.outboundXml(actor(c), id(c))));
  R.post('/api/invoices/:id/send', async (c) => json(svc.send(actor(c), id(c), parseOrThrow(v.object({ messageId: v.string({ min: 1, max: 100 }) }), await readJson(c.req)).messageId)));
  R.post('/api/invoices/:id/result', async (c) => json(svc.result(actor(c), id(c), parseOrThrow(v.object({ messageId: v.string({ min: 1, max: 100 }), ok: v.boolean(), reason: v.string({ min: 1, max: 300 }).optional() }), await readJson(c.req)))));
  R.put('/api/registry', async (c) => json(svc.setRegistry(actor(c), parseOrThrow(v.object({ invoiceNo: v.string({ min: 1, max: 40 }), registeredOn: date, revokedOn: date.optional() }), await readJson(c.req)))));
  R.post('/api/received', async (c) => {
    let xml: string; try { xml = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await readBytes(c.req, 1_000_000)); } catch (e) { if (e instanceof TypeError) throw new HttpError(422, 'UTF-8 として読めません', 'invalid'); throw e; }
    const r = svc.receive(actor(c), xml); return json(r, { status: r.replayed ? 200 : 201 });
  });
  R.get('/api/received', (c) => {
    const n = (k: string) => { const s = q(c, k); if (s === undefined) return undefined; const x = Number(s); if (!Number.isInteger(x) || x < 0) throw new HttpError(422, `${k} は 0 以上の整数で指定してください`, 'invalid'); return x; };
    return json({ items: svc.searchInbound(actor(c), { from: q(c, 'from') ? dateQ(c, 'from') : undefined, to: q(c, 'to') ? dateQ(c, 'to') : undefined, min: n('min'), max: n('max'), seller: q(c, 'seller'), status: q(c, 'status') }) });
  });
  R.get('/api/received/:id', (c) => json(svc.getInbound(actor(c), id(c))));
  R.get('/api/received/:id/xml', (c) => xmlRes(svc.inboundXml(actor(c), id(c))));
  R.post('/api/received/:id/accept', async (c) => json(svc.accept(actor(c), id(c), parseOrThrow(v.object({ note: v.string({ min: 1, max: 500 }).optional() }), (await readJsonOptional(c.req)) ?? {}).note)));
  R.post('/api/received/:id/reject', async (c) => json(svc.reject(actor(c), id(c), parseOrThrow(v.object({ note: v.string({ min: 1, max: 500 }) }), await readJson(c.req)).note)));
  R.get('/api/ledger/verify', (c) => json(svc.verifyLedger(actor(c))));

  return { app, users, svc };
}
