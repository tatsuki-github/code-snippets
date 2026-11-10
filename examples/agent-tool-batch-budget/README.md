# agent-tool-batch-budget

複数のツール呼び出しを受けたとき、呼び出し数と操作単位を合算して実行前に判定します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/n8n-Agent-Automation-Builder-Long-Term-Partner-Per-Project-Pay_~022115893133876904343/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

単位数はサーバーが定義します。予算の予約と実行の記録は永続層で原子的に行います。 [公式仕様](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/)

スニペットは `agentToolBatchBudget` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
