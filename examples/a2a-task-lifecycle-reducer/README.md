# a2a-task-lifecycle-reducer

エージェント間タスクを状態通知から更新し、別タスクの通知や終了後の巻き戻りを拒否します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

A2A状態を正規化し、アダプターが付けた単調なseqを渡します。seqはA2Aのワイヤー項目として扱いません。 [公式仕様](https://a2a-protocol.org/latest/specification/)

スニペットは `a2aTaskLifecycle` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
