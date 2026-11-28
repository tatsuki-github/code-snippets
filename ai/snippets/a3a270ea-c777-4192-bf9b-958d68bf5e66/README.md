# OpenTelemetry を Node.js サーバーに入れる（@opentelemetry/sdk-node + OTLP HTTP、resource、SIGTERM での shutdown、処理を span で包む traced()、Next.js は @vercel/otel）

ID: a3a270ea-c777-4192-bf9b-958d68bf5e66
Revision: 1
Fingerprint: df97769c69fa8dfcc2c1793aa348121f84a12ad184450e002c386a65ccb9a834

## 用途
@opentelemetry/sdk-node と OTLP/HTTP のトレース エクスポーターで、一般の Node.js サーバーに OpenTelemetry を入れる。resource に service.name・version・environment を入れ、プロセスで 1 回だけ開始し、SIGTERM / SIGINT で送り切ってから終了する。@opentelemetry/api で任意の処理を span で包む traced()（属性・例外の記録・status・同期 / 非同期）を含み、Next.js 向けに @vercel/otel の registerOTel の使用例を付ける。
- 監視（Sentry / Application Insights / OpenTelemetry）を新しい案件に組み込むときの土台として。
- @opentelemetry/sdk-node と OTLP/HTTP のトレース エクスポーターで、一般の Node.js サーバーに OpenTelemetry を入れる。resource に service.name・version・environment を入れ、プロセスで 1 回だけ開始し、SIGTERM / SIGINT で送り切ってから終了する。@opentelemetry/api で任意の処理を span で包む traced()（属性・例外の記録・status・同期 / 非同期）を含み、Next.js 向けに @vercel/otel の registerOTel の使用例を付ける。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- @opentelemetry/api: ^1.9.1 (runtime) trace・SpanStatusCode などの API（traced()）。
- @opentelemetry/exporter-trace-otlp-http: ^0.221.0 (runtime) OTLP/HTTP（JSON）のトレース エクスポーター。
- @opentelemetry/sdk-node: ^0.221.0 (runtime) NodeSDK と resources（0.x 系は破壊的変更がありうるので版を固定する）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @opentelemetry/api @opentelemetry/exporter-trace-otlp-http @opentelemetry/sdk-node。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- otelNodeSdk.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. otelNodeSdk.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（otelNodeSdk.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- 起動の最初に読み込む（node --import ./telemetry.js）。計装（instrumentations）は自分で選んで渡す（auto-instrumentations-node は重い）。既定はトレースだけで、メトリック・ログのプロバイダーは作らない（tracesOnly: false で OTEL_METRICS_EXPORTER などに従う）。送り先・ヘッダー・サンプラーは OTEL_EXPORTER_OTLP_ENDPOINT / OTEL_EXPORTER_OTLP_HEADERS / OTEL_TRACES_SAMPLER でも決められる。属性に個人情報を入れない。Next.js では NodeSDK ではなく @vercel/otel（別途 npm install、使用例のみで利用）を使う。Application Insights の Distro と同時に使わない。既存の OpenTelemetry Collector の設定（otel-collector.yaml）は受け手の設定で、これはアプリ側の送り手。
- 同梱テスト（otelNodeSdk.test.ts）で、グローバルの TracerProvider をメモリのエクスポーターに差し替え、traced() の同期・非同期・例外の記録と ERROR・Error でない値・入れ子の親子関係・属性とイベント・tracer の差し替え、resource の属性、トレースだけの設定と送り先の検証、二重開始の防止と SIGTERM での shutdown を確認。実際の Collector への送信・HTTP の計装・@vercel/otel は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（otelNodeSdk.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/observability/otelNodeSdk.ts",
    "commit": null,
    "sha256": "1204b9928a68b1ef057fd48dcbb144d06092723e9a9f2bceddae370809053552",
    "modified": false
  },
  "provenance": [
    {
      "file": "otelNodeSdk.ts",
      "path": "scripts/catalog/stack-library/observability/otelNodeSdk.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
