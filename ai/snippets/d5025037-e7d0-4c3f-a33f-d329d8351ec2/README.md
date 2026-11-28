# Next.js 用の Supabase クライアント一式（@supabase/ssr 0.12：createBrowserClient・cookies() の getAll / setAll で createServerClient・proxy.ts の updateSession と保護パスのリダイレクト・secret キーのサーバー専用クライアント）

ID: d5025037-e7d0-4c3f-a33f-d329d8351ec2
Revision: 1
Fingerprint: aba1bd5ff5ff9452355ffb53f982fbbf6af33c2117baf4de8533fb8cdef42ef1

## 用途
Next.js 16（App Router）で Supabase を使うための 4 種類のクライアント。ブラウザー用、Server Components / Server Actions / Route Handlers 用（next/headers の cookies() を getAll / setAll）、proxy.ts でのセッション更新（要求と応答の両方に Cookie を書き、キャッシュ禁止ヘッダーを付け、保護パスは ?next= 付きでログイン画面へ）、secret キーの管理用（server-only）。公開用の環境変数に secret キーが入っていたら止める検査と、オープンリダイレクトを防ぐ戻り先の検証を含む。
- Supabaseを新しい案件に組み込むときの土台として。
- Next.js 16（App Router）で Supabase を使うための 4 種類のクライアント。ブラウザー用、Server Components / Server Actions / Route Handlers 用（next/headers の cookies() を getAll / setAll）、proxy.ts でのセッション更新（要求と応答の両方に Cookie を書き、キャッシュ禁止ヘッダーを付け、保護パスは ?next= 付きでログイン画面へ）、secret キーの管理用（server-only）。公開用の環境変数に secret キーが入っていたら止める検査と、オープンリダイレクトを防ぐ戻り先の検証を含む。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- zod: ^4.6.7 (runtime) 環境変数の検証。
- @supabase/ssr: ^0.12.7 (runtime) SSR 向けの Supabase クライアント（Cookie にセッションを保存）。
- next: ^16.4.6 (runtime) next/headers・next/server を使う。
- server-only: ^0.0.1 (runtime) クライアント コンポーネントからの import をビルド時に止める目印。
- @supabase/supabase-js: ^2.119.2 (runtime) Supabase の JavaScript クライアント。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @supabase/ssr @supabase/supabase-js next server-only zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- supabaseClients.ts
- supabaseBrowser.ts
- supabaseServer.ts
- supabaseProxy.ts
- supabaseAdmin.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. supabaseClients.ts、supabaseBrowser.ts、supabaseServer.ts、supabaseProxy.ts、supabaseAdmin.ts を配置する（import のパスを調整する）。
3. example.tsx を参考に組み込む。
4. 同梱のテスト（supabaseClients.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.tsx

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- 公開してよいのは URL と publishable（anon）キーだけで、データの保護は RLS で行う。secret / service_role キーは RLS を素通りするので NEXT_PUBLIC_ を付けず、管理用クライアントを呼ぶ前に操作者の権限を確かめる。認可の判断には getClaims() / getUser() を使い、getSession() の user を信用しない。サーバー用クライアントは要求ごとに作る。proxy は Node.js ランタイムで動き、createServerClient と getClaims() の間に処理を挟まない。proxy は画面遷移の入口の確認にすぎず、Server Actions・Route Handlers でも権限を確かめる。Next.js 15 以前は proxy.ts ではなく middleware.ts / export function middleware。
- 同梱テスト（supabaseClients.test.ts）で、環境変数の検証（secret / service_role キーの拒否・http の拒否・旧 anon キー）、safeNextPath の外部 URL・//・\・制御文字・長さの拒否、サイトのオリジン、NextRequest を使った updateSession の未ログイン時のリダイレクト（next 付き）・保護外の通過・ログイン済みの通過とゲスト用パスからの戻り（@supabase/ssr と同じ形のセッション Cookie を作り、偽の fetch で Auth の /user を返す）・トークンが拒否されたときの扱い、next/headers を偽物にした getCurrentUser と Server Component で Cookie を書けない場合、管理用クライアントのキーの検査を確認。実際の Supabase への接続とブラウザー用クライアントの動作は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（supabaseClients.test.ts）を実行する。
- example.tsx の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/supabase/supabaseClients.ts",
    "commit": null,
    "sha256": "28f0ec243101106e4546fd2719a230f424400fc2b56823140859900d9d708476",
    "modified": false
  },
  "provenance": [
    {
      "file": "supabaseClients.ts",
      "path": "scripts/catalog/stack-library/supabase/supabaseClients.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "supabaseBrowser.ts",
      "path": "scripts/catalog/stack-library/supabase/supabaseBrowser.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "supabaseServer.ts",
      "path": "scripts/catalog/stack-library/supabase/supabaseServer.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "supabaseProxy.ts",
      "path": "scripts/catalog/stack-library/supabase/supabaseProxy.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "supabaseAdmin.ts",
      "path": "scripts/catalog/stack-library/supabase/supabaseAdmin.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
