/**
 * 使用例: app/api/items/[id]/route.ts
 * 一覧（app/api/items/route.ts）も同じ書き方。params のないルートでは readParams を呼ばない。
 */
import { z } from 'zod';
import { HttpError, createCorsPreflight, defineRoute, json, readJson, readParams, readQuery, type CorsOptions } from './routeHandler';

// 許可するオリジンは環境変数から（例: CORS_ORIGINS="https://app.example.com,https://admin.example.com"）
const cors: CorsOptions = {
  origins: (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  methods: ['GET', 'PATCH', 'DELETE'],
  headers: ['content-type', 'authorization'],
  credentials: true,
};

const Params = z.object({ id: z.uuid() });
const Query = z.object({ fields: z.enum(['summary', 'full']).default('summary') });
const Patch = z.object({ name: z.string().trim().min(1).max(100).optional(), done: z.boolean().optional() }).refine((v) => Object.keys(v).length > 0, '変更する項目がありません');

/** 例: 認証（Auth.js の auth() など）に置き換える。 */
async function requireUser(req: Request): Promise<{ id: string }> {
  if (!req.headers.get('authorization')) throw new HttpError(401, 'Unauthorized', 'ログインが必要です', {}, { 'www-authenticate': 'Bearer' });
  return { id: 'u_1' };
}

export const GET = defineRoute(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await readParams(ctx, Params);
  const { fields } = readQuery(req, Query);
  // const item = await db.query.items.findFirst({ where: and(eq(items.id, id), eq(items.ownerId, user.id)) });
  const item = { id, ownerId: user.id, name: '例', done: false };
  if (!item) throw new HttpError(404, 'Not Found');
  return json(fields === 'full' ? item : { id: item.id, name: item.name });
}, { cors });

export const PATCH = defineRoute(async (req, ctx) => {
  await requireUser(req);
  const { id } = await readParams(ctx, Params);
  const patch = await readJson(req, Patch, { maxBytes: 16_000 });
  return json({ id, ...patch });
}, { cors });

export const DELETE = defineRoute(async (req, ctx) => {
  await requireUser(req);
  await readParams(ctx, Params);
  return new Response(null, { status: 204 });
}, { cors });

export const OPTIONS = createCorsPreflight(cors);
