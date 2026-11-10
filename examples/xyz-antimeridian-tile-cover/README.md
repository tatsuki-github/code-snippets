# xyz-antimeridian-tile-cover

日付変更線をまたぐ地図範囲を分割し、必要なXYZタイルを重複なく求めます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/GIS-Expert-ArcGIS-Spatial-Analysis-Remote-Sensing-and-MapBox_~022096980885301062573/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

Web MercatorのXYZを対象にします。座標はタイル境界を含む扱いです。ダウンロードの許可とプロバイダー制限は利用先で確認します。 [公式仕様](https://wiki.openstreetmap.org/wiki/Slippy_map_tilenames)

スニペットは `xyzTileCover` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
