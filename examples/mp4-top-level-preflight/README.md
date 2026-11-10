# mp4-top-level-preflight

MP4のトップレベルboxを読み、moovとmdatの位置を確認します。 [関連分野の公開募集](https://www.freelancer.com/projects/bash-scripting/ffmpeg-hls-stream-processing-script)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

完全な小容量ファイルの検査用です。サイズ拡張と終端までのboxを扱い、コーデックやコンテナ全体の妥当性は検証しません。 [公式仕様](https://www.w3.org/TR/mse-byte-stream-format-isobmff/)

スニペットは `mp4BoxIndex` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
