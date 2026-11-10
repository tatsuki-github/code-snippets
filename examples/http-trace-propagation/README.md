# http-trace-propagation

OpenTelemetryで複数サービスをまたぐ処理を追跡する公開募集から、HTTPのトレース伝搬を切り出したダミー案件です。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Senior-Azure-DevOps-OpenTelemetry-Engineer_~022108029093988701021/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルでは信頼済みの接続から来た親を引き継ぎ、信頼境界の外から来た同じヘッダーでは新しいトレースを開始します。テスト用の乱数は固定しています。スニペットの既定値はWeb Cryptoを使います。 [公式仕様](https://www.w3.org/TR/trace-context/)

処理は `traceContext` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
