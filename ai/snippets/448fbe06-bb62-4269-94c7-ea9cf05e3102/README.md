# Route Handler の共通ヘルパー（Next.js 16：JSON 本文の zod 検証・problem+json のエラー・本文サイズの上限・Promise の params・クエリの検証・CORS の許可オリジンとプリフライト）

ID: 448fbe06-bb62-4269-94c7-ea9cf05e3102
Revision: 1
Fingerprint: 4238b53558ab5aa0e8e9c8cd9217354538aa697141fb13e1c733f5923b8bc96b

## 用途
app/**/route.ts のハンドラーを defineRoute で包み、HttpError を application/problem+json（RFC 9457）に、想定外の例外を中身を隠した 500 に揃える。readJson は Content-Type（415）・本文サイズ（413、読み取り中も数える）・JSON 構文（400）・zod 検証（422）を、readParams は Next.js 16 の Promise の params を、readQuery はクエリを検証する。CORS は許可したオリジンだけに返し、OPTIONS のプリフライトを作る。
- Next.js App Routerを新しい案件に組み込むときの土台として。
- app/**/route.ts のハンドラーを defineRoute で包み、HttpError を application/problem+json（RFC 9457）に、想定外の例外を中身を隠した 500 に揃える。readJson は Content-Type（415）・本文サイズ（413、読み取り中も数える）・JSON 構文（400）・zod 検証（422）を、readParams は Next.js 16 の Promise の params を、readQuery はクエリを検証する。CORS は許可したオリジンだけに返し、OPTIONS のプリフライトを作る。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- next: ^16.4.6 (runtime) next/navigation の unstable_rethrow（redirect / notFound を投げ直す）。
- zod: ^4.6.7 (runtime) 本文・params・クエリの検証（zod 4）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install next zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- routeHandler.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. routeHandler.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（routeHandler.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- CORS は認可ではないので、認証・権限は各ハンドラーで確かめる。credentials: true と '*' は併用できない（設定の誤りとして例外にする）。export しないメソッドには Next.js が 405 を返す。GET の Route Handler は既定で動的（キャッシュしない）。既存の「API エラー応答の統一（RFC 9457）」は汎用の自作版で、こちらは Next.js の Route Handler に組み込む版。
- 同梱テスト（routeHandler.test.ts）で Request を直接渡し、415 / 400 / 422 / 413（Content-Length と Content-Length なしのストリームの両方）・上限ちょうど・+json の受け入れ、Promise の params の 404、クエリの配列と 400、problem+json の形と拡張メンバー、500 の伏せ字、本物の redirect() の投げ直し、CORS の許可・不許可・エラー応答への付与・プリフライトを確認。実際の Next.js のルーティングでの動作は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（routeHandler.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/nextjs/routeHandler.ts",
    "commit": null,
    "sha256": "9c0a082a8873dbe27bcf7c3c1a15b17f826201bfeff0cfb5a2c90acdcc92ef8f",
    "modified": false
  },
  "provenance": [
    {
      "file": "routeHandler.ts",
      "path": "scripts/catalog/stack-library/nextjs/routeHandler.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
