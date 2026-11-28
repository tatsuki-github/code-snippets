# Sentry を Next.js に組み込む（@sentry/nextjs 11：instrumentation.ts の register と onRequestError、instrumentation-client.ts、withSentryConfig、個人情報を落とす beforeSend）

ID: dc7d3a0c-ab85-4df7-95b2-4eff95a71a55
Revision: 1
Fingerprint: fa54d98fab2c7f64f2a750e8232932cdd7fa71196937940c492a8b4a0688913d

## 用途
@sentry/nextjs 11 の init オプションを runtime（nodejs / edge / browser）ごとに作り、instrumentation.ts の register・onRequestError と instrumentation-client.ts から呼ぶ一式。DSN・environment・release・tracesSampleRate は環境変数から決め、dataCollection で集める範囲を絞ったうえで beforeSend / beforeBreadcrumb / beforeSendTransaction で Cookie・Authorization・メールアドレス・トークンなどを落とす。next.config は withSentryConfig（@sentry/nextjs/config）でソースマップのアップロードとリリース名を設定する。
- 監視（Sentry / Application Insights / OpenTelemetry）を新しい案件に組み込むときの土台として。
- @sentry/nextjs 11 の init オプションを runtime（nodejs / edge / browser）ごとに作り、instrumentation.ts の register・onRequestError と instrumentation-client.ts から呼ぶ一式。DSN・environment・release・tracesSampleRate は環境変数から決め、dataCollection で集める範囲を絞ったうえで beforeSend / beforeBreadcrumb / beforeSendTransaction で Cookie・Authorization・メールアドレス・トークンなどを落とす。next.config は withSentryConfig（@sentry/nextjs/config）でソースマップのアップロードとリリース名を設定する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- @sentry/nextjs: ^11.20.0 (runtime) Sentry の Next.js SDK（条件付き export で Node.js / Edge / ブラウザの SDK に解決。next.config 用は @sentry/nextjs/config）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @sentry/nextjs。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- sentryNextjs.ts
- sentryScrub.ts
- sentryNextConfig.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. sentryNextjs.ts、sentryScrub.ts、sentryNextConfig.ts を配置する（import のパスを調整する）。
3. example.tsx を参考に組み込む。
4. 同梱のテスト（sentryNextjs.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- 11 系では sendDefaultPii の代わりに dataCollection で集める範囲を決め、既定はかなり多く集める（ヘッダー・Cookie・本文・ユーザー情報）ので、このスニペットでは最小限にしている。withSentryConfig は @sentry/nextjs/config から読む。ブラウザでは process.env.NEXT_PUBLIC_* を 1 つずつ直接参照しないとビルド時に置き換わらない（clientEnv()）。tracesSampleRate は性能計測の件数で課金に効くので本番は低く（既定 0.1）。SENTRY_AUTH_TOKEN は CI の秘密情報にし、ソースマップはアップロード後に消す。tunnelRoute（/monitoring）を使うなら proxy.ts の認証から外す。DSN はブラウザに公開されるので Allowed Domains を設定する。
- 同梱テスト（sentryNextjs.test.ts）で、個人情報の除去（メール・Bearer / Basic・JWT・秘密のクエリ・Cookie と認証ヘッダー・本文・ユーザー・例外のメッセージ・extra / contexts / tags・パンくず・トランザクションの span）と誤検知（telemetry など）、runtime ごとのオプション（DSN の使い分け・environment / release の優先順・サンプリング率の検証・dataCollection）、register の runtime 判定、next.config のアップロード有無を確認（Sentry.init と withSentryConfig は偽物）。実際の Sentry への送信・ソースマップのアップロードは未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（sentryNextjs.test.ts）を実行する。
- example.tsx の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/observability/sentryNextjs.ts",
    "commit": null,
    "sha256": "946801ecbebd14deda45635f082896efeec28bdee4a38ccdf88915b48efcfbf6",
    "modified": false
  },
  "provenance": [
    {
      "file": "sentryNextjs.ts",
      "path": "scripts/catalog/stack-library/observability/sentryNextjs.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "sentryScrub.ts",
      "path": "scripts/catalog/stack-library/observability/sentryScrub.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "sentryNextConfig.ts",
      "path": "scripts/catalog/stack-library/observability/sentryNextConfig.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
