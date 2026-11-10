# agent-validated-tool-runner

モデルから届くツール引数をスキーマで検査してから実行し、内部エラーの詳細をモデルへ返さないようにします。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Senior-Engineer-RAG-LLMs-Agents-Python_~022119623686407548037/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

入力検査に加え、利用先で権限と副作用の冪等性を管理します。対応するJSON Schemaは既存バリデーターの範囲です。 [公式仕様](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/)

スニペットは `agentValidatedTools` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
