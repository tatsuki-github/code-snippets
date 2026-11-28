/**
 * 使用例: Worker の中で D1ItemRepository を使う（fetch ハンドラーを直接書く最小の形）。
 *
 * wrangler.json に d1_databases を書き（binding: "DB", migrations_dir: "migrations"）、
 * migrations/0001_init.sql を置いて `npx wrangler d1 migrations apply <DB 名> --local` → `--remote` で適用する。
 * 所有者 ID は認証済みの利用者から取る（ここでは手前の認証が付けたヘッダーを読む例。直接公開する Worker では JWT を検証する）。
 */
import type { D1Database } from '@cloudflare/workers-types';
import { D1ItemRepository, DuplicateItemError, InvalidCursorError, VersionConflictError } from './d1Repository';

type Env = { DB: D1Database };

const json = (body: unknown, status = 200) => Response.json(body, { status });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const ownerId = request.headers.get('x-authenticated-user');
    if (!ownerId) return json({ error: '認証が必要' }, 401);
    const repo = new D1ItemRepository(env.DB);
    try {
      if (url.pathname === '/items' && request.method === 'GET') {
        return json(await repo.list(ownerId, { limit: Number(url.searchParams.get('limit') ?? 20), cursor: url.searchParams.get('cursor') }));
      }
      if (url.pathname === '/items' && request.method === 'POST') {
        const body = (await request.json()) as { name: string; tags?: string[] };
        return json(await repo.create(ownerId, { name: body.name, tags: body.tags }), 201);
      }
      const match = url.pathname.match(/^\/items\/([\w-]{1,64})$/);
      if (match?.[1] && request.method === 'PATCH') {
        const ifMatch = request.headers.get('if-match');
        const item = await repo.update(ownerId, match[1], (await request.json()) as { name?: string }, {
          expectedVersion: ifMatch ? Number(ifMatch.replace(/"/g, '')) : undefined,
        });
        return item ? json(item) : json({ error: '見つからない' }, 404);
      }
      return json({ error: '見つからない' }, 404);
    } catch (err) {
      if (err instanceof DuplicateItemError) return json({ error: err.message }, 409);
      if (err instanceof VersionConflictError) return json({ error: err.message }, 412);
      if (err instanceof InvalidCursorError || err instanceof RangeError) return json({ error: err.message }, 400);
      console.error('D1 の操作に失敗', err);
      return json({ error: 'サーバー内部でエラーが発生した' }, 500);
    }
  },
};
