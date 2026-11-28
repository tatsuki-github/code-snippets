# Supabase Edge Function（projects の一覧と作成）

## 置き場所

```
supabase/functions/projects/
  index.ts      … 下の内容
  handler.ts    … supabaseEdgeFunction.ts をそのまま
  deno.json     … 同梱の deno.json（'@supabase/supabase-js' と 'zod' を npm: に対応付ける）
```

`supabase functions new projects` で雛形を作り、`index.ts` を置き換えてもよい。

## index.ts

```ts
import { createHandler } from './handler.ts';

const handler = createHandler({
  // SUPABASE_URL / SUPABASE_ANON_KEY は Edge Functions の実行環境に自動で入る
  supabaseUrl: Deno.env.get('SUPABASE_URL')!,
  supabaseKey: Deno.env.get('SUPABASE_ANON_KEY')!,
  // 呼び出し元の画面のオリジン（supabase secrets set ALLOWED_ORIGINS=https://app.example.com,http://localhost:3000）
  allowedOrigins: (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').filter(Boolean),
});

Deno.serve(handler);
```

Deno では相対 import に拡張子（`./handler.ts`）が要る。`handler.ts` 自体は相対 import をしないので、そのまま置ける。

## ローカルで動かす・デプロイする

```bash
supabase start
supabase functions serve projects --env-file supabase/functions/.env   # ALLOWED_ORIGINS を書く
supabase secrets set ALLOWED_ORIGINS=https://app.example.com
supabase functions deploy projects
```

- 関数の手前のゲートウェイでも JWT を検査する（既定の verify_jwt = true）。新しい JWT 署名鍵（非対称鍵）の
  プロジェクトで `--no-verify-jwt` にする場合も、handler の `auth.getUser(token)` で必ず確かめる。
- 関数の中で secret キーを使うと RLS を素通りする。管理用の処理（全テナントの集計など）は別の関数に分け、
  呼び出し元を限定する。

## 画面からの呼び出し

```ts
// ブラウザーの Supabase クライアントはログイン中の JWT を Authorization に付けて送る
const { data, error } = await supabase.functions.invoke('projects', {
  method: 'POST',
  body: { organization_id: orgId, name: '新しい案件' },
});
if (error) {
  // FunctionsHttpError なら error.context（Response）から { error: { code, message } } を読める
}
```

## 前提の RLS（例）

```sql
alter table public.projects enable row level security;
create policy "members can read" on public.projects for select to authenticated
  using (exists (select 1 from public.memberships m where m.organization_id = projects.organization_id and m.user_id = (select auth.uid())));
create policy "members can insert" on public.projects for insert to authenticated
  with check (created_by = (select auth.uid()) and exists (
    select 1 from public.memberships m where m.organization_id = projects.organization_id and m.user_id = (select auth.uid())));
```

管理者ロールのポリシーは既存スニペット supabaseRlsAdminPolicies を参照する。
