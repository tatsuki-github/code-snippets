# Application Insights を Node.js アプリに入れる（@azure/monitor-opentelemetry の useAzureMonitor：接続文字列・マネージド ID・サンプリング・クラウド ロール名・二重初期化の防止）

ID: 9f0a79d7-f6f7-4e32-8b88-b00b5cc43048
Revision: 1
Fingerprint: 7bb6639fe927a6009579733840682bb2916f84423e19552599873d705555b9aa

## 用途
Azure Monitor OpenTelemetry Distro の useAzureMonitor で、Express や Next.js（instrumentation.ts の nodejs ランタイム）に Application Insights を入れる。接続文字列は APPLICATIONINSIGHTS_CONNECTION_STRING から読み、マネージド ID の credential・割合 / 毎秒上限のサンプリング・クラウド ロール名とインスタンス（resource の service.*）を設定し、プロセスで 1 回だけ開始して SIGTERM で送り残しを送る。
- 監視（Sentry / Application Insights / OpenTelemetry）を新しい案件に組み込むときの土台として。
- Azure Monitor OpenTelemetry Distro の useAzureMonitor で、Express や Next.js（instrumentation.ts の nodejs ランタイム）に Application Insights を入れる。接続文字列は APPLICATIONINSIGHTS_CONNECTION_STRING から読み、マネージド ID の credential・割合 / 毎秒上限のサンプリング・クラウド ロール名とインスタンス（resource の service.*）を設定し、プロセスで 1 回だけ開始して SIGTERM で送り残しを送る。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- @azure/monitor-opentelemetry: ^1.21.0 (runtime) Azure Monitor OpenTelemetry Distro（useAzureMonitor / shutdownAzureMonitor）。
- @azure/identity: ^4.14.1 (runtime) TokenCredential の型（マネージド ID で送るとき）。
- @opentelemetry/sdk-node: ^0.221.0 (runtime) resources.resourceFromAttributes（クラウド ロール名などの resource）。Distro の依存に含まれる。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @azure/monitor-opentelemetry @azure/identity @opentelemetry/sdk-node。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- appInsights.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. appInsights.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（appInsights.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- 起動の最初に読み込む（node --import か、エントリーの 1 行目）。後から読み込んだ http・pg などは計装されない。Next.js では instrumentation.ts で NEXT_RUNTIME === 'nodejs' のときだけ動的 import し、serverExternalPackages に入れる（Edge では動かない）。サンプリングの割合（samplingRatio）を使うときは tracesPerSecond（既定 5）を 0 にしないと割合が効かない（このスニペットが自動で行う）。マネージド ID で送るには Application Insights リソースで Monitoring Metrics Publisher ロールが要る。取り込み量（GB）で課金される。App Service の自動計装や他の OpenTelemetry の登録（Sentry・@vercel/otel）と同時に使わない。
- 同梱テスト（appInsights.test.ts）で、useAzureMonitor を偽物にし、接続文字列の検証、resource の service.name / namespace / instance.id / version / deployment.environment.name、credential の受け渡し、samplingRatio と tracesPerSecond の組み立て、不正な値のエラー、二重初期化の防止、開発 / 本番での接続文字列なしの扱い、shutdown と SIGTERM の処理を確認。実際の Application Insights への送信・自動計装は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（appInsights.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/observability/appInsights.ts",
    "commit": null,
    "sha256": "6d5842f2796dc0336db2f8a913c9fa37d7d2a8849114455dbbeb4392d0738689",
    "modified": false
  },
  "provenance": [
    {
      "file": "appInsights.ts",
      "path": "scripts/catalog/stack-library/observability/appInsights.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
