import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, v } from './lib/validateInput';
import { TenantError } from './lib/multiTenant';
import { createKnowledge, KnowledgeError, type Embedder, type Limits, type Llm } from './knowledge';
import { tenantOfUser, userStore, type Role } from './repos';
import type { Pricing } from './lib/llmCost';

export type AppConfig = {
  db: DatabaseSync; jwtSecret: string; embed: Embedder; llm: Llm; pricing: Pricing; limits: Limits; allowedHosts: string[];
  now?: () => Date; log?: (l: Record<string, unknown>) => void; rate?: { global?: number };
};
type Me = { id: number; email: string; role: Role; tenantId: string };
const meOf = (c: Ctx) => c.state.me as Me;
const needAdmin = (c: Ctx) => { if (meOf(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden'); };

const docBody = v.object({ title: v.string({ max: 200 }), text: v.string({ max: 200_000 }) });
const askBody = v.object({ question: v.string({ max: 1000 }) });
const memberBody = v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }), role: v.enum(['admin', 'member'] as const).default('member') });

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'knowledge-chat', allowRegistration: false, now: () => now().getTime() });
  const kb = createKnowledge({ ...cfg, now });
  const app = createApp({ onError: (e) => console.error(e) });

  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  app.use(cors({ origins: [] }));
  app.use(bodyLimit(1_000_000));
  app.use(rateLimit({ limit: cfg.rate?.global ?? 600, windowMs: 60_000 }));
  app.use(async (c, next) => {
    if (!c.url.pathname.startsWith('/api/') || c.url.pathname === '/api/auth/login') return next();
    return auth.authenticate()(c, async () => {
      // 所属テナントは必ずサーバー側の DB から決める(リクエストの値は使わない)
      const u = c.state.user as { id: string; email: string; role: Role };
      const tenantId = tenantOfUser(db, Number(u.id));
      if (!tenantId) throw new HttpError(403, 'テナントに所属していません', 'forbidden');
      c.state.me = { id: Number(u.id), email: u.email, role: u.role, tenantId } satisfies Me;
      return next();
    });
  });
  auth.register(app, '/api/auth');

  // ドメインエラーを HTTP の応答へ変換する(ミドルウェアでは捕まえられないので、ハンドラーを包む)
  const guard = (fn: (c: Ctx) => Response | Promise<Response>) => async (c: Ctx) => {
    try {
      return await fn(c);
    } catch (e) {
      if (e instanceof KnowledgeError) throw new HttpError(e.code === 'budget_exceeded' ? 429 : e.code === 'not_found' ? 404 : 422, e.message, e.code);
      if (e instanceof TenantError) throw new HttpError(404, '見つかりません', 'not_found'); // 他テナントの ID も同じ応答にする
      throw e;
    }
  };
  const R = { get: (p: string, f: (c: Ctx) => Response | Promise<Response>) => app.get(p, guard(f)), post: (p: string, f: (c: Ctx) => Response | Promise<Response>) => app.post(p, guard(f)), delete: (p: string, f: (c: Ctx) => Response | Promise<Response>) => app.delete(p, guard(f)) };

  R.post('/api/members', async (c) => {
    needAdmin(c);
    const b = parseOrThrow(memberBody, await readJson(c.req));
    const created = users.createWithRole(b.email.toLowerCase(), await hashPassword(b.password), b.role, meOf(c).tenantId);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: created.id, email: created.email, role: created.role } }, { status: 201 });
  });

  R.post('/api/documents', async (c) => {
    needAdmin(c);
    const b = parseOrThrow(docBody, await readJson(c.req));
    const d = await kb.addDocument(meOf(c).tenantId, meOf(c).id, { title: b.title, text: b.text });
    return json({ document: { id: d.id, title: d.title, status: d.status, injectionScore: d.injectionScore } }, { status: 201 });
  });
  R.get('/api/documents', async (c) => {
    const rows = await kb.docs(meOf(c).tenantId).list();
    // 隔離中の文書は管理者だけが見える(一般メンバーには存在も見せない)
    return json({ documents: rows.filter((d) => d.status === 'active' || meOf(c).role === 'admin').map((d) => ({ id: d.id, title: d.title, status: d.status, createdAt: d.createdAt })) });
  });
  R.get('/api/documents/:id', async (c) => {
    const d = await kb.docs(meOf(c).tenantId).get(c.params.id!);
    if (d.status !== 'active' && meOf(c).role !== 'admin') throw new HttpError(404, '文書が見つかりません', 'not_found');
    return json({ document: d });
  });
  R.delete('/api/documents/:id', async (c) => {
    needAdmin(c);
    await kb.docs(meOf(c).tenantId).remove(c.params.id!);
    return new Response(null, { status: 204 });
  });
  // 隔離された文書を、内容を確認した管理者が承認する
  R.post('/api/documents/:id/approve', async (c) => {
    needAdmin(c);
    const r = db.prepare("UPDATE documents SET status = 'active' WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL AND status = 'quarantined'").run(c.params.id!, meOf(c).tenantId);
    if (r.changes === 0) throw new HttpError(404, '承認待ちの文書が見つかりません', 'not_found');
    return json({ ok: true });
  });

  R.post('/api/ask', async (c) => {
    const b = parseOrThrow(askBody, await readJson(c.req));
    return json(await kb.ask(meOf(c).tenantId, meOf(c).id, b.question));
  });
  R.get('/api/usage', (c) => {
    needAdmin(c);
    const month = c.url.searchParams.get('month') ?? now().toISOString().slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new HttpError(422, 'month は YYYY-MM で指定してください', 'validation');
    return json({ month, usage: kb.usageReport(meOf(c).tenantId, month) });
  });

  return { app, users, kb };
}
