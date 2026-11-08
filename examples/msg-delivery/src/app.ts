import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, bodyLimit, cors, onPath, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { parseOrThrow, queryObject, v } from './lib/validateInput';
import { createFieldCipher, type KeyEntry } from './lib/fieldCrypto';
import { createMfa, MfaError } from './mfa';
import { createDelivery, DeliveryError, type Actor, type PopupEvent, type PopupInput } from './delivery';
import { membershipOf, userStore } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; encryptionKeys: KeyEntry[]; activeKeyId: string; baseUrl: string; accessTtlSec?: number; now?: () => Date; log?: (l: Record<string, unknown>) => void; rate?: { global?: number; signup?: number; accept?: number; sdk?: number } };

const signupBody = v.object({ orgName: v.string({ max: 100 }), email: v.string({ email: true, max: 254 }), password: v.string({ min: 10, max: 128, trim: false }) });
const accountBody = v.object({ name: v.string({ max: 100 }), allowedOrigins: v.array(v.string({ max: 200 }), { max: 10 }).default([]), channelSecret: v.string({ min: 8, max: 200, trim: false }) });
const roleEnum = v.enum(['admin', 'editor', 'viewer'] as const);
const inviteBody = v.object({ email: v.string({ email: true, max: 254 }), orgRole: v.enum(['owner', 'member'] as const).default('member'), accountRoles: v.array(v.object({ accountId: v.string({ max: 64 }), role: roleEnum }), { max: 50 }).default([]) });
const acceptBody = v.object({ token: v.string({ max: 200 }), password: v.string({ min: 10, max: 128, trim: false }) });
const roleBody = v.object({ role: roleEnum.optional() });
const codeBody = v.object({ code: v.string({ max: 20 }) });
const design = v.object({ title: v.string({ max: 200 }), body: v.string({ min: 0, max: 1000 }).default(''), buttonLabel: v.string({ max: 60 }).optional(), buttonUrl: v.string({ max: 500 }).optional(), position: v.enum(['center', 'bottom_right', 'top_bar'] as const).default('center'), accent: v.string({ max: 7 }).default('#2563eb') });
const popupBody = v.object({
  name: v.string({ max: 200 }),
  trigger: v.object({ type: v.enum(['page_load', 'scroll', 'exit_intent', 'click'] as const), delaySec: v.number().optional(), percent: v.number().optional(), selector: v.string({ max: 200 }).optional() }),
  urlPatterns: v.array(v.string({ max: 400 }), { max: 50 }).default([]),
  cap: v.object({ mode: v.enum(['always', 'once', 'per_period', 'max_per_window', 'per_session'] as const), periodSec: v.number().optional(), max: v.number().optional(), windowSec: v.number().optional(), sessionGapSec: v.number().optional() }),
  startsAt: v.string({ max: 40 }).optional(), endsAt: v.string({ max: 40 }).optional(), design,
});
const popupPatch = v.object({ version: v.number({ int: true, min: 1 }), popup: popupBody });
const impressionBody = v.object({ popupId: v.string({ max: 64 }), visitor: v.string({ max: 80 }) });

export function buildApp(cfg: AppConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const cipher = createFieldCipher(cfg.encryptionKeys, cfg.activeKeyId);
  const users = userStore(db);
  const mfa = createMfa(db, cipher, { issuer: 'メッセージ配信管理', now: () => now().getTime() });
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'msg-delivery', accessTtlSec: cfg.accessTtlSec, allowRegistration: false, secondFactor: mfa.secondFactor, now: () => now().getTime() });
  const delivery = createDelivery(db, { cipher, mfa, users, now, baseUrl: cfg.baseUrl });
  const app = createApp({ onError: (e) => console.error(e) });

  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true }));
  // 配信 SDK(/sdk/<キー>/...)はアカウントごとに許可したサイトからだけ呼べる。管理 API は CORS を許可しない
  app.use(cors({ origins: (origin, c) => { const m = /^\/sdk\/([^/]+)\//.exec(c.url.pathname); if (!m) return false; try { return delivery.accountByKey(decodeURIComponent(m[1]!)).origins.includes(origin); } catch { return false; } }, headers: ['content-type'] }));
  app.use(bodyLimit(1_000_000));
  app.use(rateLimit({ limit: cfg.rate?.global ?? 1200, windowMs: 60_000 }));
  app.use(onPath('/api/signup', rateLimit({ limit: cfg.rate?.signup ?? 5, windowMs: 3600_000 })));
  app.use(onPath('/api/invitations/accept', rateLimit({ limit: cfg.rate?.accept ?? 20, windowMs: 3600_000 })));
  app.use(onPath('/sdk', rateLimit({ limit: cfg.rate?.sdk ?? 600, windowMs: 60_000 })));
  const PUBLIC = [/^\/api\/auth\/login$/, /^\/api\/signup$/, /^\/api\/invitations\/accept$/];
  app.use(async (c, next) => {
    const p = c.url.pathname;
    if (!p.startsWith('/api/') || PUBLIC.some((r) => r.test(p))) return next();
    return auth.authenticate()(c, async () => {
      const u = c.state.user as { id: string; email: string };
      const m = membershipOf(db, Number(u.id));
      if (!m) throw new HttpError(403, '組織に所属していないか、停止中です', 'forbidden');
      c.state.actor = { userId: Number(u.id), email: u.email, m } satisfies Actor;
      return next();
    });
  });
  auth.register(app, '/api/auth');

  type H = (c: Ctx) => Response | Promise<Response>;
  const guard = (fn: H): H => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      if (e instanceof DeliveryError) {
        const status = { not_found: 404, forbidden: 403, invalid: 422, conflict: 409, mfa_required: 403, bad_signature: 400, rate_limited: 429 }[e.code];
        throw new HttpError(status, e.message, e.code, e.details);
      }
      if (e instanceof MfaError) throw new HttpError(e.code === 'invalid_code' ? 401 : e.code === 'mfa_required' ? 403 : 409, e.message, e.code);
      throw e;
    }
  };
  const R = { get: (p: string, f: H) => app.get(p, guard(f)), post: (p: string, f: H) => app.post(p, guard(f)), put: (p: string, f: H) => app.put(p, guard(f)), patch: (p: string, f: H) => app.patch(p, guard(f)), delete: (p: string, f: H) => app.delete(p, guard(f)) };
  const actor = (c: Ctx) => c.state.actor as Actor;

  R.post('/api/signup', async (c) => {
    const b = parseOrThrow(signupBody, await readJson(c.req));
    const r = await delivery.signup(b);
    if (r === 'email_taken') throw new HttpError(409, 'このメールアドレスは登録できません', 'email_taken');
    return json({ user: { id: r.id, email: r.email } }, { status: 201 });
  });

  // 二要素認証
  R.post('/api/mfa/setup', (c) => json(mfa.setup(actor(c).userId, actor(c).email), { headers: { 'cache-control': 'no-store' } }));
  R.post('/api/mfa/enable', async (c) => json(await mfa.enable(actor(c).userId, parseOrThrow(codeBody, await readJson(c.req)).code), { headers: { 'cache-control': 'no-store' } }));
  R.post('/api/mfa/disable', async (c) => (await mfa.disable(actor(c).userId, parseOrThrow(codeBody, await readJson(c.req)).code), new Response(null, { status: 204 })));
  R.get('/api/mfa', (c) => json({ enabled: mfa.isEnabled(actor(c).userId), recoveryCodesLeft: mfa.remainingRecoveryCodes(actor(c).userId) }));

  // アカウント・招待・メンバー
  R.post('/api/accounts', async (c) => json({ account: delivery.createAccount(actor(c), parseOrThrow(accountBody, await readJson(c.req))) }, { status: 201 }));
  R.get('/api/accounts', (c) => json({ accounts: delivery.listAccounts(actor(c)) }));
  R.post('/api/invitations', async (c) => json(await delivery.invite(actor(c), parseOrThrow(inviteBody, await readJson(c.req))), { status: 201 }));
  R.get('/api/invitations', (c) => json({ invitations: delivery.listInvitations(actor(c)) }));
  R.delete('/api/invitations/:id', (c) => (delivery.revokeInvitation(actor(c), c.params.id!), new Response(null, { status: 204 })));
  R.post('/api/invitations/accept', async (c) => {
    const b = parseOrThrow(acceptBody, await readJson(c.req));
    return json(await delivery.acceptInvitation(b.token, b.password), { status: 201 });
  });
  R.get('/api/members', (c) => json({ members: delivery.members(actor(c)) }));
  R.put('/api/accounts/:accountId/members/:userId', async (c) => {
    const b = parseOrThrow(roleBody, await readJson(c.req));
    delivery.setRole(actor(c), Number(c.params.userId), c.params.accountId!, b.role ?? null);
    return json({ ok: true });
  });

  // ポップアップ
  R.post('/api/accounts/:accountId/popups', async (c) => json({ popup: delivery.createPopup(actor(c), c.params.accountId!, parseOrThrow(popupBody, await readJson(c.req)) as PopupInput) }, { status: 201 }));
  R.get('/api/accounts/:accountId/popups', (c) => json({ popups: delivery.listPopups(actor(c), c.params.accountId!) }));
  R.patch('/api/accounts/:accountId/popups/:id', async (c) => {
    const b = parseOrThrow(popupPatch, await readJson(c.req));
    return json(delivery.updatePopup(actor(c), c.params.accountId!, c.params.id!, b.version, b.popup as PopupInput));
  });
  for (const ev of ['activate', 'pause', 'archive'] as const) R.post(`/api/accounts/:accountId/popups/:id/${ev}`, (c) => json({ popup: delivery.transition(actor(c), c.params.accountId!, c.params.id!, ev as PopupEvent) }));
  R.get('/api/accounts/:accountId/stats', (c) => {
    const q = parseOrThrow(v.object({ from: v.string({ max: 10 }), to: v.string({ max: 10 }) }), queryObject(c.url));
    return json(delivery.stats(actor(c), c.params.accountId!, q.from, q.to));
  });

  // 配信 SDK(未ログイン)
  R.get('/sdk/:key/popup', (c) => {
    const q = parseOrThrow(v.object({ url: v.string({ max: 2000 }), visitor: v.string({ max: 80 }) }), queryObject(c.url));
    return json(delivery.decide(c.params.key!, q.url, q.visitor), { headers: { 'cache-control': 'no-store' } });
  });
  R.post('/sdk/:key/impressions', async (c) => {
    const b = parseOrThrow(impressionBody, await readJson(c.req));
    return json(delivery.recordImpression(c.params.key!, b.popupId, b.visitor), { status: 201 });
  });
  // メッセージ基盤からの配信結果(署名つき)
  R.post('/webhooks/messages/:key', async (c) => {
    const raw = await c.req.text();
    if (raw.length > 500_000) throw new HttpError(413, '大きすぎます', 'payload_too_large');
    return json(await delivery.ingest(c.params.key!, raw, c.req.headers.get('x-line-signature') ?? c.req.headers.get('x-signature')));
  });

  return { app, users, mfa, delivery, cipher };
}
