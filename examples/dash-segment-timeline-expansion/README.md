# dash-segment-timeline-expansion

MPDのSegmentTimelineから、取り出すセグメントの時刻と長さを展開します。 [関連分野の公開募集](https://www.freelancer.com/projects/bash-scripting/ffmpeg-hls-stream-processing-script)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

整数tickで扱います。負のrepeatは次の明示時刻かPeriod終端で制限し、展開上限を設けます。 [公式仕様](https://dashif.org/Guidelines-TimingModel/)

スニペットは `dashSegmentTimeline` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
