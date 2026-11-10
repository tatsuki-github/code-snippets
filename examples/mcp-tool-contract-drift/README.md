# mcp-tool-contract-drift

ツール一覧の前後差分から、追加・削除と説明やスキーマが変わったツールを検出します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Agent-Chatbot-Developer-Powered-Application-with-WhatsApp-CRM-Integration_~022117317517887301733/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

比較結果をレビューと承認の更新に使います。ツール説明は外部から届くデータとして扱い、命令として解釈しません。 [公式仕様](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)

スニペットは `mcpToolContractDiff` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
