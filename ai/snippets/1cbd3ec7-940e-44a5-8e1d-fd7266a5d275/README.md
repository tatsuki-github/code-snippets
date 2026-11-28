# Hono RPC の型付きクライアント（hono/client の hc<AppType>：メソッドチェーンで定義したサーバーのルートから型を得る・Bearer トークンの付与・タイムアウトと中断・エラーを ApiError にそろえる unwrap）

ID: 1cbd3ec7-940e-44a5-8e1d-fd7266a5d275
Revision: 1
Fingerprint: 903a4c0d93bb759d560025fe1f0b67d4f31e1a4bae8a7c763d883c187645fa9f

## 用途
サーバー（rpcServer.ts：basePath('/api') の下にメソッドチェーンで todos の CRUD を定義し、zod の入力の型を z.input で出す）の AppType を使い、createApiClient() で hc<AppType> の型付きクライアントを作る。呼ぶたびに getToken で Authorization を付け、タイムアウトと呼び出し側の AbortSignal を合わせ、unwrap() で成功時の本文の型を取り出し、4xx / 5xx・タイムアウト・中断・接続失敗を ApiError（status・code・issues・retryable）にそろえる。
- Cloudflare Workers（Hono / D1）を新しい案件に組み込むときの土台として。
- サーバー（rpcServer.ts：basePath('/api') の下にメソッドチェーンで todos の CRUD を定義し、zod の入力の型を z.input で出す）の AppType を使い、createApiClient() で hc<AppType> の型付きクライアントを作る。呼ぶたびに getToken で Authorization を付け、タイムアウトと呼び出し側の AbortSignal を合わせ、unwrap() で成功時の本文の型を取り出し、4xx / 5xx・タイムアウト・中断・接続失敗を ApiError（status・code・issues・retryable）にそろえる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- hono: ^4.13.0 (runtime) サーバーの Hono と hono/client の hc。クライアント側も同じ版にそろえる（型がずれる）。
- zod: ^4.6.7 (runtime) サーバー側（rpcServer.ts）の入力の検証。
- Node.js 20 以上（ESM・TypeScript strict）。npm install hono zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- honoRpcClient.ts
- rpcServer.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. honoRpcClient.ts、rpcServer.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（honoRpcClient.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- 型はルートをメソッドチェーンで続けて書いたときだけ伝わる（app.get(...); app.post(...) と分けると AppType が空になる）。notFound と onError はチェーンの外に足す（型に影響しない）。hono/validator の素の型は出力の型を入力に使うため、zod の default() の項目がクライアントで必須になる。そのため zv で z.input を入力の型に明示している。クライアントは import type { AppType } だけを使い、サーバーのコードを束ねない。ルートが多いと tsc が遅くなる（Hono の勧めに従い、ルートを分けて型を作るか、事前にコンパイルした型を使う）。AbortSignal.any と AbortSignal.timeout の組み合わせが Node で発火しなかったため、タイムアウトは AbortController と setTimeout で作っている。
- 同梱テスト（vitest。hc の fetch にサーバーの app.request を渡し、ネットワークに出ない）で作成・取得・一覧・更新・削除の型（expectTypeOf）と値、res.status で絞り込んだ本文の型、409 / 400（issues）/ 404 の ApiError、getToken による Authorization の付与、$url、タイムアウトと中断（status 0）、接続失敗と JSON でない 502、サーバーの想定外の例外の 500 を確認。hono 4.13.23・zod 4.6.7・Node 22 で実行。ブラウザ・本番の Workers との通信は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（honoRpcClient.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/workers/honoRpcClient.ts",
    "commit": null,
    "sha256": "968f8292d7f6f59c7ad5bad3784a59a58594aca721543a41fa7baa17bfd672c8",
    "modified": false
  },
  "provenance": [
    {
      "file": "honoRpcClient.ts",
      "path": "scripts/catalog/stack-library/workers/honoRpcClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "rpcServer.ts",
      "path": "scripts/catalog/stack-library/workers/rpcServer.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
