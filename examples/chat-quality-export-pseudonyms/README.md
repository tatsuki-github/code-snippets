# chat-quality-export-pseudonyms

同じ評価エクスポート内だけで発言者を関連付け、別テナントのログと連絡先を除きます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Enterprise-Platform-Programme-Platform-Engineering-LLM-Implementation-and-MLOps_~022107122176048446459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

エクスポートごとに異なる秘密鍵を使います。仮名化したログにも機密記述が残り得るため保管権限を管理します。 [公式仕様](https://genai.owasp.org/llmrisk/llm022025-sensitive-information-disclosure/)

スニペットは `chatExportPseudonyms` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
