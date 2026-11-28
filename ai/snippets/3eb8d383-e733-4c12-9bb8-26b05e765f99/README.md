# Supabase Edge Function の handler（Deno：許可したオリジンだけの CORS とプリフライト・Authorization の利用者トークンで createClient と auth.getUser・RLS を効かせたままの一覧と作成・エラーの JSON・deno.json の imports）

ID: 3eb8d383-e733-4c12-9bb8-26b05e765f99
Revision: 2
Fingerprint: 8e2900c621fabb79e60f9b5402fbf3ff58749f64134e2e63e7ba665411f4c7f0

## 用途
Supabase Edge Functions（Deno）で使う handler を createHandler(config) で作る。許可したオリジンだけに CORS を返し、Authorization の利用者の JWT で Supabase のクライアントを作って auth.getUser で確かめ、RLS を効かせたまま projects の一覧と作成を行う。Content-Type・本文の大きさ・JSON・入力（zod）を検証し、Postgres / PostgREST のエラーを 401 / 403 / 409 / 400 / 500 の JSON に変換する。Deno のグローバルを使わないので Node.js の vitest でも試せ、deno.json の imports で npm: に対応付ける。
- Supabaseを新しい案件に組み込むときの土台として。
- Supabase Edge Functions（Deno）で使う handler を createHandler(config) で作る。許可したオリジンだけに CORS を返し、Authorization の利用者の JWT で Supabase のクライアントを作って auth.getUser で確かめ、RLS を効かせたまま projects の一覧と作成を行う。Content-Type・本文の大きさ・JSON・入力（zod）を検証し、Postgres / PostgREST のエラーを 401 / 403 / 409 / 400 / 500 の JSON に変換する。Deno のグローバルを使わないので Node.js の vitest でも試せ、deno.json の imports で npm: に対応付ける。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- @supabase/supabase-js: ^2.119.2 (runtime) Deno では deno.json で npm:@supabase/supabase-js@2 に対応付ける。
- zod: ^4.6.7 (runtime) Deno では deno.json で npm:zod@4 に対応付ける。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @supabase/supabase-js zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- supabaseEdgeFunction.ts
- deno.json

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. supabaseEdgeFunction.ts、deno.json を配置する（import のパスを調整する）。
3. example.md を参考に組み込む。
4. 同梱のテスト（supabaseEdgeFunction.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.md

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- 利用者向けの処理に secret / service_role キーを使わない（RLS を素通りする）。RLS のポリシー（select と insert の with check）を別途用意する（例は使用例、管理者用は既存スニペット supabaseRlsAdminPolicies）。Origin ヘッダーのない要求（サーバー間・curl）は CORS の対象外なので通すが、認証は必須。新しい JWT 署名鍵で verify_jwt を無効にする場合も handler の getUser で確かめる。Deno では相対 import に拡張子が要る（index.ts から './handler.ts'）。allowedOrigins に本番とプレビューのオリジンを入れ忘れると画面から呼べない。
- 同梱テスト（supabaseEdgeFunction.test.ts）で、偽の fetch で Auth と PostgREST の応答を返し、プリフライトと許可外のオリジン、Authorization の欠落・無効なトークン、secret キーの拒否、一覧のクエリ（利用者の JWT・organization_id・limit）と入力の誤り・405、作成で created_by をトークンの利用者に固定すること、42501 / 23505 / 想定外のエラーの変換と詳細を返さないこと、415・不正な JSON・入力の誤り・413 を確認。Deno の実行環境（supabase functions serve / deploy）での動作は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（supabaseEdgeFunction.test.ts）を実行する。
- example.md の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/supabase/supabaseEdgeFunction.ts",
    "commit": null,
    "sha256": "3051e333aac2223309e4be1e6bac423753e45540444307182673bc280fc48085",
    "modified": false
  },
  "provenance": [
    {
      "file": "supabaseEdgeFunction.ts",
      "path": "scripts/catalog/stack-library/supabase/supabaseEdgeFunction.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "deno.json",
      "path": "scripts/catalog/stack-library/supabase/deno.json",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
