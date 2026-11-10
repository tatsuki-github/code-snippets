# smpte-dropframe-cue

放送素材の29.97／59.94 fpsタイムコードを、欠番を考慮して連続フレーム番号に変換します。 [関連分野の公開募集](https://www.freelancer.com/projects/bash-scripting/ffmpeg-hls-stream-processing-script)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

セミコロンで表すドロップフレームと24時間内のラベルを扱います。複数日の通算やノンドロップフレームは対象外です。 [公式仕様](https://www.ffmpeg.org/doxygen/9.0/timecode_8c_source.html)

スニペットは `smpteDropframe` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
