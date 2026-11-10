# a2a-artifact-text-assembly

エージェントから届く分割成果物を、appendとlastChunkを照合して確定します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

TextPartを連結する用途に限定します。受信順のseqはアダプターで付け、バイナリや外部URLは別処理にします。 [公式仕様](https://a2a-protocol.org/latest/specification/)

スニペットは `a2aArtifactAssembly` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
