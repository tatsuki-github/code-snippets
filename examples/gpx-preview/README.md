# gpx-preview

オフライン対応のGPSナビ開発の公開募集から、GPXの取り込みと経路プレビューを切り出したダミー案件です。UTF-8のGPX 1.1を地図に渡せるGeoJSONに変換し、区間ごとの距離と累積上昇を付けます。 [募集要項](https://www.upwork.com/freelance-jobs/apply/App-Developer-for-GPS-Navigation-App_~022112660481788407302/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/walk.gpx > /tmp/walk.geojson
```

サンプルでは予定ルート1本と歩行記録2区間が出力されます。歩行記録の距離は約111 mと56 m、累積上昇は7 mと0 mです。トラックが途切れた場所は別の地物に分け、標高が欠けた区間の累積上昇は `null` にします。

対象はGPX 1.1の `rte` と `trk` です。距離は球面近似で、日付変更線を横断する区間はエラーを返します。プレビュー用データの生成までを扱います。 [GPX 1.1スキーマ](https://www.topografix.com/GPX/1/1/)

変換は `gpxPreview` に分離しています。ルートでMCPをビルドした後、案件ディレクトリで `npm run fetch:snippets` を実行すると、XML解析と距離計算の依存ファイルも再取得できます。
