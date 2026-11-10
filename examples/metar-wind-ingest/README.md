# metar-wind-ingest

METARとSPECIから地上風のグループを読み、固定風向、可変風向、無風を区別します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

地上風の抽出に限定します。月・年の補完や運航上の判断は行いません。 [公式仕様](https://www.weather.gov/media/surface/SFCTraining.pdf)

スニペットは `metarWind` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
