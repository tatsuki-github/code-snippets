# intel-hex-flash-plan

ファームウェアのIntel HEXを検査し、実機へ書き込む前のアドレス区間を抽出します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Industrial-IoT-Gateway-Engineer_~022112554580286206775/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

00、01、04レコードに限定し、実際の書き込みや機種固有の許可領域判定は利用先で行います。 [公式仕様](https://www.keil.com/support/docs/1584/default.htm)

スニペットは `intelHexSegments` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
