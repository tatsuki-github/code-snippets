# Prisma 7 のスキーマとクライアントの組み込み

同梱の `schema.prisma` を `prisma/schema.prisma` に、`prismaClient.ts` を `src/lib/prismaClient.ts` などに置く。
Drizzle 版（drizzleSchema）と同じテーブル構造（organizations / users / memberships / projects）。

## インストールと生成

```bash
npm install @prisma/client@7 @prisma/adapter-pg@7 pg dotenv
npm install -D prisma@7
npx prisma generate                 # src/generated/prisma に生成（output の場所）
npx prisma migrate dev --name init  # 開発 DB に適用し、prisma/migrations/ に SQL を残す
npx prisma migrate deploy           # 本番・CI（未適用の SQL を流すだけ。スキーマの差分は取らない）
```

生成物（`src/generated/prisma`）は `.gitignore` に入れ、`postinstall` やビルド前に `prisma generate` を実行する。

## prisma.config.ts（プロジェクトのルート）

Prisma 7 では接続先を `schema.prisma` ではなくここに書く。環境変数は自動では読まれないので dotenv を読む。

```ts
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // migrate は DDL 権限のある直接接続（pooler の transaction モードではない）にする
    url: env('DATABASE_URL_DIRECT'),
  },
});
```

## クライアントを 1 つだけ作る（src/lib/db.ts）

```ts
import 'server-only';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';
import { createSingleton } from './prismaClient';

export const prisma = createSingleton('prisma', () => {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL!,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5), // サーバーレスは小さく
    statement_timeout: 15_000,
  });
  return new PrismaClient({ adapter, log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'] });
});
```

## Route Handler でのエラーの扱い

```ts
import { prisma } from '@/lib/db';
import { prismaErrorToHttp, retryOnTransactionConflict } from '@/lib/prismaClient';

export async function POST(req: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  // 認証と「orgId に所属しているか」の確認をここで行う（省略）
  try {
    const body = await req.json(); // 実際は zod で検証する
    const project = await prisma.project.create({ data: { organizationId: orgId, name: body.name } });
    return Response.json(project, { status: 201 });
  } catch (err) {
    const http = prismaErrorToHttp(err);
    if (http) return Response.json(http.body, { status: http.status });
    console.error(err);
    return Response.json({ error: { code: 'internal', message: 'サーバーでエラーが発生しました' } }, { status: 500 });
  }
}

// Serializable のトランザクションは P2034 で失敗しうるので再試行する
export async function transfer(orgId: string) {
  return retryOnTransactionConflict(() =>
    prisma.$transaction(
      async (tx) => {
        const count = await tx.project.count({ where: { organizationId: orgId, status: 'active' } });
        if (count >= 100) throw new Error('上限に達しています');
        return tx.project.create({ data: { organizationId: orgId, name: `案件 ${count + 1}` } });
      },
      { isolationLevel: 'Serializable', timeout: 10_000 },
    ),
  );
}
```

## 冪等なシード（prisma/seed.ts）

```ts
const org = await prisma.organization.upsert({
  where: { slug: 'demo' },
  update: { name: 'デモ組織' },
  create: { slug: 'demo', name: 'デモ組織' },
});
await prisma.membership.upsert({
  where: { organizationId_userId: { organizationId: org.id, userId } },
  update: {}, // 既存のロールは上書きしない
  create: { organizationId: org.id, userId, role: 'owner' },
});
```

## 注意

- テナントのデータは、すべての `where` に `organizationId` を入れる（`findUnique({ where: { id } })` だけで引かない）。
  複合ユニークを使うなら `findFirst({ where: { id, organizationId } })` にする。
- `prisma migrate dev` は開発 DB をリセットすることがある。本番・共有 DB では `migrate deploy` だけを使う。
- 列の削除・改名は 2 回のリリースに分ける（追加 → データ移行 → 旧列の削除）。
