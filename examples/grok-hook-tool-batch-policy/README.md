# grok-hook-tool-batch-policy

同じ応答から生じたすべてのツール呼び出しを検査し、外部ツールの名前・ツールセット・検証済みオリジン・対象を照合します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

許可する操作の引数形状を明示します。フックに送られない操作の制御は接続サービスや実行環境側に置きます。 [公式仕様](https://docs.x.ai/grok-bot/inference-hooks)

スニペットは `grokHookToolBatchPolicy` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
