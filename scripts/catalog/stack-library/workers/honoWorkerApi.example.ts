/**
 * 使用例: src/index.ts に置く。wrangler.json（同梱）の main が src/index.ts を指す。
 *
 * 準備:
 *   npx wrangler d1 create items-db            → 出力の database_id を wrangler.json に書く
 *   npx wrangler kv namespace create CACHE     → 出力の id を wrangler.json に書く
 *   npx wrangler d1 migrations apply items-db --local   （migrations/ に items の CREATE TABLE を置く）
 *   npx wrangler dev                            → http://localhost:8787/healthz
 *   npx wrangler deploy --env production
 * 型: `npx wrangler types` で Env の型を生成できるが、ここでは honoWorkerApi.ts の Bindings を正とする（vars を増やしたら両方そろえる）。
 * JWT の発行元（Auth0・Entra ID・Supabase など）に合わせて JWT_ISSUER / JWT_AUDIENCE / JWKS_URL を設定する。
 */
import { Hono } from 'hono';
import app, { createApp, requireScope, zv, type AppEnv } from './honoWorkerApi';
import { z } from 'zod';

// 1) そのまま公開する場合
export default app;

// 2) ルートを足す場合: createApp() で作ったアプリに、同じ AppEnv 型のサブアプリを足す
const reports = new Hono<AppEnv>().get('/', requireScope('reports:read'), zv('query', z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) })), async (c) => {
  const { month } = c.req.valid('query');
  const { results } = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM items WHERE owner_id = ?1 AND substr(created_at, 1, 7) = ?2')
    .bind(c.var.user.sub, month)
    .all<{ n: number }>();
  return c.json({ month, created: results[0]?.n ?? 0 });
});
export const extended = createApp();
// /api 配下は bearerJwt が掛かっている。別の接頭辞に置くなら、その接頭辞にも bearerJwt() を use する。
extended.route('/api/reports', reports);
