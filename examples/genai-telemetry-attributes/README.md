# genai-telemetry-attributes

モデル呼び出しの属性とトークン数を、プロンプトや回答本文を含めずに計測基盤へ渡します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Enterprise-Platform-Programme-Platform-Engineering-LLM-Implementation-and-MLOps_~022107122176048446459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

モデル・プロバイダー名はサーバーの設定値を使います。採用するOpenTelemetryのセマンティック規約バージョンを運用側で固定します。 [公式仕様](https://opentelemetry.io/docs/specs/semconv/registry/attributes/gen-ai/)

スニペットは `genAiTelemetry` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
