# workflow-approval-form-admission

ボットの承認カードから返る値を、提示した選択肢、入力上限、フォームの版に照合します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Expert-Needed-Build-Business-Workflows_~022119105962722180461/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

署名と提出者の権限を検証してから呼び出します。ブラウザから届くフォーム定義は信頼しません。 [公式仕様](https://chat-sdk.dev/docs/modals)

スニペットは `workflowApprovalForm` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
