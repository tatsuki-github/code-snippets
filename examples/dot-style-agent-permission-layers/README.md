# dot-style-agent-permission-layers

接続済みアプリの操作権限に組織と利用者の制約を重ね、現在のポリシー版で判定します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Expert-Needed-Build-Business-Workflows_~022119105962722180461/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

ポリシーとアプリ権限はサーバーから渡します。対象が明示されていない場合は遮断します。 [公式仕様](https://openai.com/index/introducing-dots/)

スニペットは `agentPermissionLayers` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
