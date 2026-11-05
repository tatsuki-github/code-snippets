import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json } from './lib/httpApp';
import { accessLog, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { registerCrud } from './lib/crudResource';
import { createAuth } from './lib/authApi';
import { v, type Infer } from './lib/validateInput';
import { customerRepo, userStore, type Customer } from './repos';
import { registerInvoices } from './invoices';
import { serveStatic } from './lib/staticFiles';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; publicDir?: string; log?: (l: Record<string, unknown>) => void; loginRate?: number };

const customerCreate = v.object({ name: v.string({ max: 100 }), email: v.string({ email: true, max: 254 }), invoiceRegNumber: v.string({ pattern: /^T\d{13}$/ }).optional() });
const customerUpdate = v.object({ name: v.string({ max: 100 }).optional(), email: v.string({ email: true, max: 254 }).optional(), invoiceRegNumber: v.string({ pattern: /^T\d{13}$/ }).optional() });

export function buildApp(cfg: AppConfig) {
  const users = userStore(cfg.db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'invoice-admin' });
  const app = createApp({ onError: (e) => console.error(e) });

  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ csp: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:" }));
  app.use(cors({ origins: [] }));
  app.use(rateLimit({ limit: cfg.loginRate ?? 300, windowMs: 60_000 }));
  app.use(serveStatic(cfg.publicDir ?? 'dist/public'));
  // /api/auth の register / login 以外の /api はすべて認証必須
  app.use(async (c, next) => {
    const p = c.url.pathname;
    const open = p === '/api/auth/register' || p === '/api/auth/login';
    return p.startsWith('/api/') && !open ? auth.authenticate()(c, next) : next();
  });

  app.get('/healthz', () => json({ status: 'ok' }));
  auth.register(app, '/api/auth');
  registerCrud<Customer, Infer<typeof customerCreate> & { invoiceRegNumber: string | null }, Infer<typeof customerUpdate>>(app, '/api/customers', {
    repo: customerRepo(cfg.db), createSchema: customerCreate as never, updateSchema: customerUpdate, sortable: ['name', 'email'], filterable: ['email'],
    authorize: (c, action) => {
      const u = c.state.user as { role: string } | undefined;
      if (action === 'delete' && u?.role !== 'admin') throw new HttpError(403, '削除は管理者のみ可能です', 'forbidden');
    },
  });
  registerInvoices(app, cfg.db);
  return { app, users };
}
