# Express 4 の API の土台（async ハンドラーの例外の受け渡し・リクエスト ID・セキュリティヘッダー・許可リストの CORS・本文サイズの上限・zod の検証・problem+json のエラーと 404・グレースフルシャットダウン）

ID: 41cc7d28-d4a0-448f-a011-3a845d39f54b
Revision: 1
Fingerprint: b0991476ffbf8699fcbced60260fd1f9670767a47c68a88627dfb9bcd878512b

## 用途
createApp() で本番向けの Express 4 アプリを組み立てる。Express 4 が拾わない async ハンドラーの例外を next(err) へ渡す asyncHandler、形式を検査するリクエスト ID、helmet 相当の最小のセキュリティヘッダー（依存なし）、完全一致の許可リストの CORS と preflight、本文サイズの上限（超過は 413）、zod で body・query・params を検証して 400（問題の場所つき）にする validate、HttpError と想定外の例外（500 の定型文・詳細はログだけ）を application/problem+json で返す errorHandler と notFound、SIGTERM で処理中のリクエストを待って止める gracefulShutdown を備える。
- Express（Node.js の API）を新しい案件に組み込むときの土台として。
- createApp() で本番向けの Express 4 アプリを組み立てる。Express 4 が拾わない async ハンドラーの例外を next(err) へ渡す asyncHandler、形式を検査するリクエスト ID、helmet 相当の最小のセキュリティヘッダー（依存なし）、完全一致の許可リストの CORS と preflight、本文サイズの上限（超過は 413）、zod で body・query・params を検証して 400（問題の場所つき）にする validate、HttpError と想定外の例外（500 の定型文・詳細はログだけ）を application/problem+json で返す errorHandler と notFound、SIGTERM で処理中のリクエストを待って止める gracefulShutdown を備える。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) Node.js の標準モジュール。
- http: 対応バージョン未確認 (builtin) Node.js の標準モジュール。
- express: ^4.21.2 (runtime) Web フレームワーク（5.x では async の扱いが違うので、この部品は 4.x 向け。5.x では asyncHandler が不要になる）。
- zod: ^4.6.7 (runtime) 入力の検証（z.strictObject・z.email・z.coerce など zod 4 の書き方）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install express zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- expressApi.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. expressApi.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（expressApi.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- Express 4 向け。本文のパースは express.json の標準で、JSON 以外（multipart など）は含まない。レート制限・認証は含まない（認証はサーバー側セッションの部品、レート制限はログイン試行の制限や API ミドルウェア集の部品と組み合わせる）。securityHeaders は API 向けの最小で、HTML を返すなら CSP を調整する。リバースプロキシの裏に置くときは trust proxy を段数に合わせて設定する（クライアントの IP をログや制限に使うため）。gracefulShutdown は Node 18.2 以上の closeIdleConnections を使う。 型定義は npm install -D @types/express で入れる。
- 同梱テスト（vitest。実際に Express を一時ポートで起動して fetch で確認）で /healthz とセキュリティヘッダー・X-Powered-By なし、リクエスト ID の引き継ぎと不正値の作り直し、zod の検証（正常・未知の項目・型違い・空・複数の場所）、クエリの型変換と既定値、壊れた JSON の 400 と大きすぎる本文の 413、async/sync の例外と HttpError、500 で内部情報を出さずログにだけ残ること、404 の problem+json、CORS の許可・拒否・preflight、処理中のリクエストの完了を待つシャットダウンを確認。express 4.22.3・zod 4.6.7・Node 22 で実行。本番のリバースプロキシ・負荷での動作は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（expressApi.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/express/expressApi.ts",
    "commit": null,
    "sha256": "3a42e3dee6cce69bd3812a65dcb2ffc8485725ca5b979664e57d51092c67d446",
    "modified": false
  },
  "provenance": [
    {
      "file": "expressApi.ts",
      "path": "scripts/catalog/stack-library/express/expressApi.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
