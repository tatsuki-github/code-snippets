# workflow-multi-role-approval

同じ提案版に対する承認を役割別に数え、担当者の二重投票と自分の申請の承認を防ぎます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Expert-Needed-Build-Business-Workflows_~022119105962722180461/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

承認者の一覧はサーバーから渡します。承認後の操作は提案ダイジェストと結び付け、永続ストアで一度だけ確定します。 [公式仕様](https://openai.com/index/introducing-dots/)

スニペットは `workflowApprovalQuorum` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
