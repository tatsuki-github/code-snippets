# dot-style-agent-draft-approval

承認後に宛先や件名、本文が変わっていないことをハッシュと有効期限で確かめ、送信計画を作ります。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Expert-Needed-Build-Business-Workflows_~022119105962722180461/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

CLIは送信計画を返します。送信側で配信IDを一意に登録し、承認者と下書きIDを信頼できる台帳から読み込みます。 [公式仕様](https://openai.com/index/introducing-dots/)

スニペットは `agentDraftApprovalBinding` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
