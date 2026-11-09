# subtitle-converter

スマートTV向け動画プレーヤーの公開募集から、外部字幕のタイミング調整を切り出したダミー案件。SRT を UTF-8 の WebVTT に変換し、再生位置に合わせて字幕を一括で遅延・前倒しする。サンプルは自作の日本語・ヘブライ語字幕。[公開募集](https://www.upwork.com/freelance-jobs/apply/Smart-IPTV-Player-App-webOS-Samsung-Tizen-VIDAA-embedded-Hebrew-subtitles_~022117908046896087785/)

## 実行

```bash
npm ci
npm test
npm run build
npm start -- samples/captions.srt /tmp/captions.vtt --offset-ms=-500
```

この例は字幕を 500 ms 前倒しし、3 件から 2 件を出力する。調整後に 0 ms 以前で終わる字幕を 1 件除外し、0 ms をまたぐ字幕 1 件は開始を 0 ms に補正する。正の値を指定すると遅延し、省略すると時刻を維持する。

- 入力は番号・時刻・本文を持つプレーンテキストの SRT。既定は UTF-8（BOM 可）で、Shift_JIS の場合は `--encoding=shift_jis` を追加する。
- 出力は開始時刻順。番号・字幕の重なり・本文内の改行を保持し、装飾タグは文字として表示する。
- 不正なブロックは行番号つきで報告する。出力先は新規ファイルを指定する。

WebVTT はブラウザの `<track kind="subtitles">` で読み込める。動画の再生・字幕の抽出・既存の WebVTT の調整・テレビ実機への組み込みは別工程。 [WebVTT 仕様](https://www.w3.org/TR/webvtt/)

変換処理は `src/lib/srtToWebVtt.ts` に分離した。ルートで MCP をビルドした後、このディレクトリで `npm run fetch:snippets` を実行するとカタログから再取得できる。
