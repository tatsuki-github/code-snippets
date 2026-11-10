# a2a-delegation-data-minimization

別のエージェントに渡す項目を明示的に選び、同じ担当へ戻る循環や再委任の増えすぎを防ぎます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

プロジェクトと送信先の許可はサーバー設定で渡します。委任データに生の認証情報を入れません。 [公式仕様](https://a2a-protocol.org/latest/specification/)

スニペットは `a2aDelegationScope` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
