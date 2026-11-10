# workflow-human-correction-resume

レビュー担当者が訂正できる項目を絞り、古い版への訂正で新しい結果を上書きしないようにします。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Expert-Needed-Build-Business-Workflows_~022119105962722180461/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

訂正できる値は文字列かnullです。状態と再開キーは永続層の同じトランザクションで保存します。 [公式仕様](https://www.rfc-editor.org/rfc/rfc7396.html)

スニペットは `workflowHumanCorrection` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
