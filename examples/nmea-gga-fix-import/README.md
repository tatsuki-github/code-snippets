# nmea-gga-fix-import

GPS受信機のGGA文を検査し、測位できた行から緯度経度と高度を取り出します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

GGAの単一文を扱います。測位品質0は座標なしとして保持し、時刻には受信日の情報を付与しません。 [公式仕様](https://www.gpsd.io/NMEA.html#_gga_global_positioning_system_fix_data)

スニペットは `nmeaGgaFix` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
