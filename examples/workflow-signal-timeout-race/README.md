# workflow-signal-timeout-race

外部完了通知を受信時刻で照合し、遅れて配送された期限内通知を取りこぼさないようにします。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Business-Process-Automation-Expert-Needed-urgently-Agents-Workflows-issues_~022114784111314730693/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

watermarkは、その時刻までの永続受信記録を読み切った値です。永続層で最初の確定を一意にします。 [公式仕様](https://docs.temporal.io/develop/typescript/message-passing)

スニペットは `workflowSignalDeadline` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
