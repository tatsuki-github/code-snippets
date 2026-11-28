# Cloudflare Workers の Hono API（Hono 4.13：Bindings の型・hono/cors と secure-headers・zod を hono/validator で検証・problem+json の onError / notFound・JWKS をキャッシュする Bearer JWT・D1 と KV のキャッシュ・wrangler.json）

ID: c304ec0d-8648-4c43-b458-c399be329c51
Revision: 2
Fingerprint: d660e018e4b492c2d5b5332fb3bd781769396b35b60d5b45828a27256d5d5ae0

## 用途
createApp() で Workers 用の Hono アプリを組み立てる。Bindings（D1・KV・環境変数）の型、許可リストの CORS、secureHeaders、リクエスト ID、本文サイズの上限、zod による検証（@hono/zod-validator を使わず hono/validator で包む）、エラーと 404 を application/problem+json で返す onError / notFound、JWKS を isolate 内でキャッシュして RS256 / ES256・iss・aud・exp を確かめる認証ミドルウェアとスコープの要求、/api 配下のルートのまとまり（D1 の CRUD と KV の読み取りキャッシュ）を `export default app` で出す。wrangler.json の雛形つき。
- Cloudflare Workers（Hono / D1）を新しい案件に組み込むときの土台として。
- createApp() で Workers 用の Hono アプリを組み立てる。Bindings（D1・KV・環境変数）の型、許可リストの CORS、secureHeaders、リクエスト ID、本文サイズの上限、zod による検証（@hono/zod-validator を使わず hono/validator で包む）、エラーと 404 を application/problem+json で返す onError / notFound、JWKS を isolate 内でキャッシュして RS256 / ES256・iss・aud・exp を確かめる認証ミドルウェアとスコープの要求、/api 配下のルートのまとまり（D1 の CRUD と KV の読み取りキャッシュ）を `export default app` で出す。wrangler.json の雛形つき。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- hono: ^4.13.0 (runtime) Web フレームワーク（hono/cors・hono/secure-headers・hono/jwt・hono/validator・hono/body-limit・hono/request-id を使う）。
- @cloudflare/workers-types: ^5.20261128.0 (runtime) D1Database・KVNamespace の型（import type だけ。npm install -D で入れる）。
- zod: ^4.6.7 (runtime) 入力の検証（z.uuid・z.strictObject など zod 4 の書き方）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install hono zod @cloudflare/workers-types。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- honoWorkerApi.ts
- wrangler.json

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. honoWorkerApi.ts、wrangler.json を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（honoWorkerApi.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- hono/jwt の jwk ミドルウェアは JWKS を毎回取り直してキャッシュしないので、verifyWithJwks に自前のキャッシュ（10 分・未知の kid は 30 秒の cooldown つきで取り直し・取得失敗時は古い鍵）を渡している。キャッシュは isolate ごとで、isolate をまたいでは共有されない。hono の verify は exp のないトークンも通すため、exp と sub を別に必須にしている。CORS_ORIGINS は完全一致の許可リスト（* は使わない）。KV は結果整合（書き込みが他の地域に届くまで最大 60 秒ほど）なので、更新・削除のあとは KV のキーを消すが、すぐに古い値が返ることがある。wrangler.json の ID・ドメインは置き換える。D1 の作成と migrations の適用（wrangler d1 migrations apply）は別に行う。
- 同梱テスト（vitest。node:sqlite で本物の SQL を実行する偽の D1・Map の偽の KV・crypto.subtle で作った RSA 鍵と hono の sign で署名したトークン、JWKS の取得は偽の fetch）で /healthz とセキュリティヘッダー、CORS の許可・拒否と preflight、トークンなし・期限切れ・aud 違い・exp なし・スコープ不足の 401 / 403 と WWW-Authenticate、JWKS のキャッシュと未知の kid での取り直し、zod の検証と JSON でない本文の 400（problem+json・場所つき）、作成・一覧・取得・削除、他人の item の 404、同名の 409、JWKS が取れないときの 503、KV のキャッシュ（X-Cache）、本文サイズの 413、404 と 500 の problem+json を app.request で確認。hono 4.13.23・zod 4.6.7・Node 22 で実行。wrangler dev・本番の Workers での動作は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（honoWorkerApi.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/workers/honoWorkerApi.ts",
    "commit": null,
    "sha256": "cea1fa9183c2a38f1ae0d9b1e407d91e28953bc71422f570d88309336f9864a8",
    "modified": false
  },
  "provenance": [
    {
      "file": "honoWorkerApi.ts",
      "path": "scripts/catalog/stack-library/workers/honoWorkerApi.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "wrangler.json",
      "path": "scripts/catalog/stack-library/workers/wrangler.json",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
