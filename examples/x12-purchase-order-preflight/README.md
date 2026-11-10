# x12-purchase-order-preflight

EDIで受け取った850発注のISA・GS・STの制御番号、件数、発注番号を検査します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/EDI-Consultants-with-expertise-scoping-out-for-integration-platforms_~022116091851619741670/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

単一ISAと単一GS内の850を扱います。パートナー固有の必須項目や承認応答は利用先で検証します。 [公式仕様](https://x12.org/flow/supply-chain)

スニペットは `x12OrderEnvelope` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
