# workflow-operator-dry-run

提案された変更を実行前に確認し、対象環境と許可された操作の範囲から外れた変更を止めます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Expert-Needed-Build-Business-Workflows_~022119105962722180461/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

入力は操作メタデータだけです。実行時は承認、同一版の照合、権限確認を行います。 [公式仕様](https://openai.com/index/introducing-dots/)

スニペットは `workflowChangePreview` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
