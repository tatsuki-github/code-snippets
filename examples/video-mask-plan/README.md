# video-mask-plan

動画に映った顧客情報の黒塗り依頼から、位置と表示時間が既知の領域を覆う処理を切り出したダミー案件です。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Quick-Video-Edits_~022114536600251709560/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/masks.json
```

サンプルは64×48の映像で、左上が (8, 8) の16×16領域を、先頭フレームから0.5秒以上1.5秒未満のフレームで黒塗りします。

対象は不透明な映像です。座標は回転や拡縮を反映したフィルター入力フレーム基準です。固定の領域と時間を人が指定し、CLIは `-vf` に渡すフィルター文字列を出力します。音声や他トラックは処理範囲外です。 [仕様](https://ffmpeg.org/ffmpeg-filters.html#drawbox)

FFmpegがある環境では、次のコマンドで白いサンプル映像に適用できます。

```bash
filter=$(npm --silent start -- samples/masks.json)
ffmpeg -f lavfi -i 'color=white:s=64x48:r=4:d=2' -vf "$filter" -an /tmp/masked-demo.mp4
```

変換・検証は `redactionFilter` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
