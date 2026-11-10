# llm-prompt-version-lock

プロンプトとモデル設定を同じ版として固定し、後から違う内容を同じ版名で公開する操作を拒否します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Enterprise-Platform-Programme-Platform-Engineering-LLM-Implementation-and-MLOps_~022107122176048446459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

版とハッシュの一意性は永続層で保証します。プロンプトやツール設定に秘密鍵を含めないようにします。 [公式仕様](https://www.rfc-editor.org/rfc/rfc8785.html)

スニペットは `llmPromptRevisionLock` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
