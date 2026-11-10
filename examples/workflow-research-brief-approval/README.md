# workflow-research-brief-approval

調査の根拠、ブリーフ生成、承認、配信計画をDAGとしてつなぎ、再試行と承認待ちを確認します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/n8n-Agent-Automation-Builder-Long-Term-Partner-Per-Project-Pay_~022115893133876904343/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

ローカルの生成処理と配信計画を使います。実行台帳のCAS、承認サービス、送信outboxは呼び出し側に接続します。 [公式仕様](https://docs.temporal.io/develop/typescript/message-passing)

スニペットは `workflowResearchBriefApproval` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
