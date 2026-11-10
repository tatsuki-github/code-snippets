# a2a-agent-card-skill-endpoint

外部エージェントのカードから、要求スキルを持つ許可済みのHTTPS接続先を選びます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

正規化済みのカードを入力します。発行元と認証方式は別に検証し、ネットワーク層でもDNS解決とリダイレクトを管理します。 [A2A仕様](https://a2a-protocol.org/latest/specification/)

スニペットは `a2aSkillEndpoint` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
