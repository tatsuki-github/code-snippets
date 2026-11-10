# wav-pcm-ingest-check

WAVE音源のチャンクをたどり、PCM形式、1フレームの幅、サンプル数を照合します。 [関連分野の公開募集](https://www.freelancer.com/projects/bash-scripting/ffmpeg-hls-stream-processing-script)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

RIFFの非圧縮PCM形式1を扱います。RF64、RIFX、浮動小数点、WAVE_FORMAT_EXTENSIBLEは別処理にします。 [公式仕様](https://learn.microsoft.com/en-us/windows/win32/xaudio2/resource-interchange-file-format--riff-)

スニペットは `wavPcmLayout` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
