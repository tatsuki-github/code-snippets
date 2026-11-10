# agent-connector-secret-binding

実行テナント・コネクタ・アクション・許可された送信先に資格情報の参照を束縛します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/n8n-Agent-Automation-Builder-Long-Term-Partner-Per-Project-Pay_~022115893133876904343/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

モデルへ渡すツール定義には参照も含めず、実行側でのみVaultの値を解決します。リダイレクトやDNSの接続制御は送信側で行います。 [公式仕様](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

スニペットは `agentConnectorSecretBinding` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
