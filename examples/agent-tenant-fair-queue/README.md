# agent-tenant-fair-queue

テナントごとの同時実行枠を守り、ラウンドロビンで待機中のジョブを選びます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/n8n-Agent-Automation-Builder-Long-Term-Partner-Per-Project-Pay_~022115893133876904343/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

キューの選択・枠の確保・カーソル保存は同じトランザクションで確定します。期限切れは別経路で記録してください。 [公式仕様](https://kueue.sigs.k8s.io/docs/concepts/fair_sharing/)

スニペットは `agentTenantFairQueue` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
