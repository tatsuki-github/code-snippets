# raster-world-file-footprint

World Fileの6係数を読み、ピクセル中心と画像外周の違いを考慮して四隅を求めます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/GIS-Expert-ArcGIS-Spatial-Analysis-Remote-Sensing-and-MapBox_~022096980885301062573/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

CRSを推定しません。画像とWorld Fileの組み合わせ、および座標系は別途確認します。 [公式仕様](https://pro.arcgis.com/en/pro-app/latest/help/data/imagery/world-files-for-raster-datasets.htm)

スニペットは `worldFileFootprint` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
