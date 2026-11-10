# agent-approved-action-binding

人が承認した操作を署名し、操作実行時に担当者・期限・変更されていない引数を照合します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Senior-Engineer-RAG-LLMs-Agents-Python_~022119623686407548037/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

発行は本人確認と承認が済んだサーバーで行います。grantIdの一度限りの消費を実行記録と原子的に処理します。 [公式仕様](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/)

スニペットは `agentActionGrant` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
