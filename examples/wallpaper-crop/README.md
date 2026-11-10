# wallpaper-crop

オーダー壁紙のプレビュー改修から、壁の縦横比と商品画像の焦点で切り抜き矩形を決める部分を切り出したダミー案件です。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Shopify-Developer-Custom-Wallpaper-Crop-Configurator-Liquid-JavaScript_~022097233774254713773/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/wall.json
```

サンプルは1500×1000の元画像を縦長の1:2に切り抜きます。右端近くの焦点を残すため、左上 (1000, 0) から500×1000の矩形を選びます。

焦点は左上を (0, 0)、右下を (1, 1) として指定します。CLIは元画像上の矩形を返し、小数座標を保持します。ピクセルへの丸めと画像編集は別工程です。

変換・検証は `focalCrop` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
