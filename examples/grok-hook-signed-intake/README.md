# grok-hook-signed-intake

署名済みの生ボディを照合し、テナントとリクエストIDで再配信を判定します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

公式の署名方式に合わせてローカルで署名し、重複と生ボディ改変を検証します。

claimは原子的な登録に接続します。拒否や許可の返却側は、正当な再配信に対し保存済みの判定を取得してください。 [公式仕様](https://docs.x.ai/grok-bot/inference-hooks)

スニペットは `grokHookSignedIntake` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
