# agent-artifact-export-manifest

隔離環境から出力された成果物を、許可フォルダー、サイズ、型、チェックサムで検査します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/n8n-Agent-Automation-Builder-Long-Term-Partner-Per-Project-Pay_~022115893133876904343/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

入力は信頼済みのファイル一覧です。実際に読むときは実パスとシンボリックリンクを照合し、ハッシュを再確認します。 [公式仕様](https://vercel.com/docs/vercel-sandbox)

スニペットは `agentArtifactExport` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
