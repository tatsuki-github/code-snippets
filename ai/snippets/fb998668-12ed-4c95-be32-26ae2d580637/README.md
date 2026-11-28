# AI チャットのモデルを環境変数で切り替える（Vercel AI SDK 7：Anthropic Claude / Azure OpenAI・キーなしの Entra ID・設定の検証）

ID: fb998668-12ed-4c95-be32-26ae2d580637
Revision: 1
Fingerprint: 934def03e42027b46b665c44def2dee8681c15f94ff077009b88b2ab534f4773

## 用途
AI_PROVIDER で Anthropic（Claude）と Azure OpenAI を切り替えて Vercel AI SDK 7 の LanguageModel を作る。環境変数を zod で検証し、不足を変数名だけのエラーで知らせる。Azure はキーがなければ DefaultAzureCredential（マネージド ID）で認証し、モデル ID は環境変数で上書きできる（既定 claude-sonnet-5-5）。
- AI チャット（Vercel AI SDK）を新しい案件に組み込むときの土台として。
- AI_PROVIDER で Anthropic（Claude）と Azure OpenAI を切り替えて Vercel AI SDK 7 の LanguageModel を作る。環境変数を zod で検証し、不足を変数名だけのエラーで知らせる。Azure はキーがなければ DefaultAzureCredential（マネージド ID）で認証し、モデル ID は環境変数で上書きできる（既定 claude-sonnet-5-5）。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- @ai-sdk/anthropic: ^4.0.111 (runtime) Vercel AI SDK の Anthropic プロバイダー。
- @ai-sdk/azure: ^4.0.133 (runtime) Vercel AI SDK の Azure OpenAI プロバイダー（azure(deployment) は Responses API）。
- @azure/identity: ^4.14.1 (runtime) DefaultAzureCredential と getBearerTokenProvider。
- ai: ^7.0.184 (runtime) Vercel AI SDK 本体（LanguageModel の型）。
- zod: ^4.6.0 (runtime) 環境変数の検証。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @ai-sdk/anthropic @ai-sdk/azure @azure/identity ai zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- chatModel.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. chatModel.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（chatModel.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- AI SDK 7 は Node.js 22 以上・ESM のみ。@ai-sdk/azure 4 系の azure(deployment) は Responses API（/openai/v1）を使い、apiKey を渡さないと AZURE_API_KEY を自動で読むため、ここでは明示して渡す。Entra 認証には実行 ID に Cognitive Services OpenAI User が必要。モデル ID（claude-sonnet-5-5 など）はアカウントで使えるものに合わせる。従量課金のため、ヘルスチェックなどで頻繁に呼ばない。
- 同梱テスト（chatModel.snippet-test.ts）で環境変数の検証（既定値・上書き・不足と誤りのエラー文に値を含めないこと）と、偽の fetch で Anthropic の URL・x-api-key・モデル ID、Azure の v1 エンドポイント・Entra の Bearer トークンとスコープ・キー認証の api-key ヘッダーを確認。実際の Anthropic / Azure OpenAI への接続は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（chatModel.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/ai-chat/chatModel.ts",
    "commit": null,
    "sha256": "d0a8836ef03a92bf7d712d61583ce01f43c98db8cc5cba1da7f48cc12a8e10b8",
    "modified": false
  },
  "provenance": [
    {
      "file": "chatModel.ts",
      "path": "scripts/catalog/stack-library/ai-chat/chatModel.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
