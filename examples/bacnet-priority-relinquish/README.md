# bacnet-priority-relinquish

BACnetの優先順位配列から有効値を求め、上位の解除で下位の値へ戻る動作を再現します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Industrial-IoT-Gateway-Engineer_~022112554580286206775/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

数値コマンドのローカルシミュレーションです。機器へ送信せず、予約優先度6には外部の操作を適用しません。 [公式仕様](https://www.ashrae.org/file%20library/technical%20resources/standards%20and%20guidelines/standards%20addenda/135-1995_addendum-b-2000.pdf)

スニペットは `bacnetPrioritySimulation` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
