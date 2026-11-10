# grok-hook-audit-correlation

同じテナントとリクエストIDのログを突合し、疎通確認を集計対象から分離します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

識別子と判定コードだけを出力します。セッションIDは複数の会話で共有されます。 [公式仕様](https://docs.x.ai/grok-bot/inference-hooks)

スニペットは `grokHookAuditCorrelation` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
