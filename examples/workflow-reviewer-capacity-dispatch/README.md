# workflow-reviewer-capacity-dispatch

レビュー待ちの案件を期限の早い順に、担当可能なレビュアーへ割り当てます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Expert-Needed-Build-Business-Workflows_~022119105962722180461/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

担当者の権限と稼働状況は信頼できる台帳から渡します。割り当ての予約は保存時に再検査します。 [公式仕様](https://learn.microsoft.com/en-us/power-automate/get-started-approvals)

スニペットは `workflowReviewerCapacity` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
