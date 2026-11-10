# mcp-tool-token-audience-scope

署名確認済みのトークンを、対象MCPサーバーと必要スコープに照合します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Agent-Chatbot-Developer-Powered-Application-with-WhatsApp-CRM-Integration_~022117317517887301733/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

JWT署名と鍵の信頼性の検証を済ませてから呼び出します。発行元・resource・ツール別スコープはサーバー設定です。 [公式仕様](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

スニペットは `mcpTokenBinding` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
