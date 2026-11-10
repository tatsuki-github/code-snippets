# dot-style-agent-routine-revocation

定期タスクが登録されたときの権限と現在の接続状態を比較し、失効や接続の変更で一時停止します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Expert-Needed-Build-Business-Workflows_~022119105962722180461/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

自動再開はせず、利用者が新しい権限を確認したうえで登録を更新します。 [公式仕様](https://openai.com/index/introducing-dots/)

スニペットは `agentRoutineRevocation` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
