# app-store-sales-units

App Store ConnectのSales and Trendsレポートから、SKUと国ごとの正負のUnitsを集計します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/iOS-App-Launch-Specialist-App-Store-Connect-TestFlight-ASO-Growth_~022112583795110194096/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

同じSKU・国の売上と返品を相殺し、別の国や商品と混在させません。 商品名に含まれる引用符はTSVの区切りとして扱いません。

解凍・UTF-8デコード済みのSummary Sales Reportが対象です。対象商品種別の選択は利用先で行います。Unitsは金額や純ダウンロード数とは別の指標です。 [公式仕様](https://developer.apple.com/help/app-store-connect/reference/reporting/summary-sales-report/)

スニペットは `appStoreSalesUnits` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
