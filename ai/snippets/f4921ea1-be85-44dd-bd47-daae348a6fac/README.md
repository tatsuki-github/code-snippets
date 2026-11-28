# Supabase Auth の Server Actions とコールバック（メール＋パスワード・マジックリンク OTP・OAuth の開始と PKCE・サインアウト・/auth/callback の exchangeCodeForSession と verifyOtp・next の同一オリジン検証）

ID: f4921ea1-be85-44dd-bd47-daae348a6fac
Revision: 1
Fingerprint: 625626a84b2e8996dc0d07f8d5925e958a7b12002017e3a8d8985e585e35d324

## 用途
Next.js の Server Actions で、メール＋パスワードのサインイン、マジックリンク（登録の有無を漏らさない応答・新規登録はさせない）、許可したプロバイダーだけの OAuth の開始、サインアウトを行い、OAuth とメールのリンクの戻り先の Route Handler で code の交換（PKCE）または token_hash の確認をしてセッションを Cookie に書く。戻り先の next は同一オリジンのパスに限定し、オープンリダイレクトを防ぐ。useActionState で使う結果の形と入力の検証（zod）を含む。
- Supabaseを新しい案件に組み込むときの土台として。
- Next.js の Server Actions で、メール＋パスワードのサインイン、マジックリンク（登録の有無を漏らさない応答・新規登録はさせない）、許可したプロバイダーだけの OAuth の開始、サインアウトを行い、OAuth とメールのリンクの戻り先の Route Handler で code の交換（PKCE）または token_hash の確認をしてセッションを Cookie に書く。戻り先の next は同一オリジンのパスに限定し、オープンリダイレクトを防ぐ。useActionState で使う結果の形と入力の検証（zod）を含む。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- next: ^16.4.6 (runtime) next/headers・next/navigation・next/cache・next/server を使う。
- zod: ^4.6.7 (runtime) フォームの入力の検証。
- @supabase/ssr: ^0.12.7 (runtime) SSR 向けの Supabase クライアント。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @supabase/ssr next zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- supabaseAuthActions.ts
- authCallbackRoute.ts
- supabaseServer.ts
- supabaseClients.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. supabaseAuthActions.ts、authCallbackRoute.ts、supabaseServer.ts、supabaseClients.ts を配置する（import のパスを調整する）。
3. example.tsx を参考に組み込む。
4. 同梱のテスト（supabaseAuthActions.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- Supabase ダッシュボードの Site URL と Redirect URLs に NEXT_PUBLIC_SITE_URL/auth/callback を登録する（Host ヘッダーは使わない）。PKCE の code_verifier はログインを始めたブラウザーの Cookie にあるため、別のブラウザーでメールのリンクを開くと code の交換は失敗する（token_hash 方式のメールテンプレートなら通る）。'use server' のファイルは async 関数しか export できない。redirect() を try / catch の中で呼ばない。総当たり対策は Supabase のレート制限と CAPTCHA で行う。OAuth のプロバイダーはダッシュボードで有効にし、許可リスト（google / github / azure）を合わせる。
- 同梱テスト（supabaseAuthActions.test.ts）で、next/headers・next/navigation・next/cache を偽物にし、偽の fetch で Supabase Auth の応答を返して、パスワードのサインインの成功（セッション Cookie・revalidatePath・next への遷移）・外部の next の拒否・失敗時の文言・入力の誤り、マジックリンクの redirect_to と create_user: false・未登録と同じ応答・レート制限、OAuth の認可 URL（redirect_to・PKCE の s256）と code_verifier の Cookie・許可外のプロバイダー、サインアウト、/auth/callback の token_hash の確認・オープンリダイレクトの拒否・パスワード再設定・失敗時のリダイレクトを確認。実際の Supabase への接続は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（supabaseAuthActions.test.ts）を実行する。
- example.tsx の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/supabase/supabaseAuthActions.ts",
    "commit": null,
    "sha256": "c7e6daceffd48ee133cae327d91e296d4ebcf592708d5974ba558b6125615089",
    "modified": false
  },
  "provenance": [
    {
      "file": "supabaseAuthActions.ts",
      "path": "scripts/catalog/stack-library/supabase/supabaseAuthActions.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "authCallbackRoute.ts",
      "path": "scripts/catalog/stack-library/supabase/authCallbackRoute.ts",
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
      "file": "supabaseClients.ts",
      "path": "scripts/catalog/stack-library/supabase/supabaseClients.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
