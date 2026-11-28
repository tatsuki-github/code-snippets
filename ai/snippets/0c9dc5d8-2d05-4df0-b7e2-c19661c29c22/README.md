# Clerk を Next.js 16 に組み込む（proxy.ts の clerkMiddleware + createRouteMatcher、組織のロール・権限、Route Handler / Server Action で未ログインは 401、Webhook の署名検証）

ID: 0c9dc5d8-2d05-4df0-b7e2-c19661c29c22
Revision: 1
Fingerprint: 8700117ea7762bdf089f35d95d9374e23fe0a831e995789ef5ba994d916c6655

## 用途
@clerk/nextjs 7（Clerk Core 3）を Next.js 16 に組み込む土台。proxy.ts 用の clerkMiddleware で公開・保護・管理者ルートを分け（API は 401 / 403 の JSON、画面はサインインへ）、Route Handler / Server Action では auth() で組織とロール・権限を確かめる。Webhook は @clerk/nextjs/webhooks の verifyWebhook で署名を検証し、イベントの種類ごとに冪等に処理する。
- 認証サービスの組み込みを新しい案件に組み込むときの土台として。
- @clerk/nextjs 7（Clerk Core 3）を Next.js 16 に組み込む土台。proxy.ts 用の clerkMiddleware で公開・保護・管理者ルートを分け（API は 401 / 403 の JSON、画面はサインインへ）、Route Handler / Server Action では auth() で組織とロール・権限を確かめる。Webhook は @clerk/nextjs/webhooks の verifyWebhook で署名を検証し、イベントの種類ごとに冪等に処理する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- @clerk/nextjs: ^7.10.10 (runtime) Clerk の Next.js SDK（server・webhooks のサブパスを使う）。
- next: ^16.4.6 (runtime) NextRequest / NextResponse（proxy と Webhook の受け口）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @clerk/nextjs next。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- clerkNextjs.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. clerkNextjs.ts を配置する（import のパスを調整する）。
3. example.tsx を参考に組み込む。
4. 同梱のテスト（clerkNextjs.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- Clerk は外部の有料サービス（無料枠あり）で、ユーザー情報は Clerk に置かれる。Core 3 で <SignedIn> / <SignedOut> / <Protect> は削除され <Show when=...> に置き換わった（古い記事のコードは動かない）。組織のロールは 'org:admin' のように org: 付きで、組織を有効にしないと orgId は常にない。proxy の matcher は proxy.ts に直接書く。proxy で守っていても、データに触る Route Handler / Server Action の中で必ず確認する。Webhook は再送・順不同で届くので冪等に処理し、受け口は公開ルートにする（署名で守る）。既存の JWT・パスワード ハッシュの自作スニペットとは別物で、認証そのものを Clerk に任せる。
- 同梱テスト（clerkNextjs.test.ts）で、本物の createRouteMatcher によるルートの分類、proxy の本体（未ログインの API 401・画面のリダイレクト・管理ルートの 403 と書き換え）、auth() を偽物にした requireClerkUser / withClerkAuth（組織・ロール・権限）、本物の verifyWebhook に svix 形式で署名した要求を渡した署名検証（改ざん・古いタイムスタンプ・ヘッダーなし）と冪等処理を確認。実際の Clerk（キー・セッション・Webhook の送信）との接続は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（clerkNextjs.test.ts）を実行する。
- example.tsx の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/auth/clerkNextjs.ts",
    "commit": null,
    "sha256": "3dbfa2c4973ee0b717b939b62f4da7319ff1716057cb694759f03ddd5d5047ed",
    "modified": false
  },
  "provenance": [
    {
      "file": "clerkNextjs.ts",
      "path": "scripts/catalog/stack-library/auth/clerkNextjs.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
