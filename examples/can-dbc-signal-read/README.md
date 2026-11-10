# can-dbc-signal-read

CANフレームからビット位置と長さで信号を切り出し、符号と係数を適用します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Industrial-IoT-Gateway-Engineer_~022112554580286206775/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

DBC Intelリトルエンディアンの整数信号が対象です。Motorola順、マルチプレクス、CAN ID照合は利用先で扱います。 [公式仕様](https://docs.openvehicles.com/en/latest/components/vehicle_dbc/docs/dbc-primer.html)

スニペットは `canIntelSignal` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
