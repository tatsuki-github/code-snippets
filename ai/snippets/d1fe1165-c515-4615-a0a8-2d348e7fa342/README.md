# Supabase の型付きクエリの部品（supabase gen types の Database 型・select の列から推論される行の型・{ data, error } を throw に変換・エラーコードの分類と HTTP 状態・range のページングと count・ilike のエスケープ・RPC）

ID: d1fe1165-c515-4615-a0a8-2d348e7fa342
Revision: 1
Fingerprint: 31ef2bab4629e3749c80b7517c61bfa189797960153e43cdec5fe37e272a959f

## 用途
supabase gen types で作る Database 型を SupabaseClient に渡し、列の指定から行の型が推論されるクエリを書くための部品。{ data, error } を成功なら値・失敗なら SupabaseQueryError（not_found / conflict / forbidden / unauthorized / invalid_input / unavailable と HTTP の状態）にする must / mustMaybe、range と count によるページング（1 件多く取って次の有無を判定・範囲外は空）、ilike のエスケープ、テナントで絞る projects の一覧・取得・作成・更新・RPC の例を含む。生成物と同じ形の小さな Database 型を同梱する。
- Supabaseを新しい案件に組み込むときの土台として。
- supabase gen types で作る Database 型を SupabaseClient に渡し、列の指定から行の型が推論されるクエリを書くための部品。{ data, error } を成功なら値・失敗なら SupabaseQueryError（not_found / conflict / forbidden / unauthorized / invalid_input / unavailable と HTTP の状態）にする must / mustMaybe、range と count によるページング（1 件多く取って次の有無を判定・範囲外は空）、ilike のエスケープ、テナントで絞る projects の一覧・取得・作成・更新・RPC の例を含む。生成物と同じ形の小さな Database 型を同梱する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- @supabase/supabase-js: ^2.119.2 (runtime) 型（SupabaseClient・PostgrestError）だけを import する。
- zod: ^4.6.7 (runtime) ページの値の検証。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @supabase/supabase-js zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- supabaseTypedQueries.ts
- database.types.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. supabaseTypedQueries.ts、database.types.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（supabaseTypedQueries.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- database.types.ts は例であり、案件では supabase gen types typescript の出力で置き換え、マイグレーションのたびに生成し直す。count: 'exact' は表全体を数えるので大きな表では遅い（目安で足りるなら 'estimated'）。PostgREST の max-rows（既定 1000）を超える range は切り詰められる。並びを一意にしないとページの境目で行が重なる・抜ける。RLS で見えない行は「存在しない」と区別できない（更新・取得は not_found になる）。SupabaseQueryError の message には DB の詳細が入るので、応答には toJSON() の形だけを返す。
- 同梱テスト（supabaseTypedQueries.test.ts）で、偽の fetch を渡した本物の supabase-js クライアントにより、一覧の要求（select の列・organization_id・status・ilike のエスケープ・order・offset と limit・Prefer の count）と Content-Range の件数・最後のページ・範囲外（PGRST103）・ページの値の拒否・RLS の拒否、maybeSingle の 0 行、作成の本文と一意制約違反、更新の not_found、RPC の要求と結果を確認し、expectTypeOf で select の列と RPC から推論される型を型検査で確認。実際の Supabase への接続は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（supabaseTypedQueries.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/supabase/supabaseTypedQueries.ts",
    "commit": null,
    "sha256": "a5289c461e95c903efe1cd16f2be11c28ea1d095448eeffbf6ef04b1b4ce765b",
    "modified": false
  },
  "provenance": [
    {
      "file": "supabaseTypedQueries.ts",
      "path": "scripts/catalog/stack-library/supabase/supabaseTypedQueries.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "database.types.ts",
      "path": "scripts/catalog/stack-library/supabase/database.types.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
