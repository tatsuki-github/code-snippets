# agent-role-tool-inventory

セッションの権限に合うツールだけをモデルに公開し、書き込み操作には承認要否を付けます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Senior-Engineer-RAG-LLMs-Agents-Python_~022119623686407548037/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

実行直前にも同じ権限を再確認します。ツールの定義と役割はサーバーで管理します。 [公式仕様](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/)

スニペットは `agentToolScope` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
