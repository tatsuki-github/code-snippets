# voice-transcript-final-order

順不同の文字起こしイベントから、最新の確定セグメントだけを時刻順にまとめます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Voice-Agent-Developer-Needed-Phone-Answering-Appointment-Booking-Google-Calendar-Integration_~022109699101149695284/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

各認識サービスのイベントを共通形式へ変換してから使います。最新版が途中結果なら、その区間は確定一覧に入れません。 [公式仕様](https://cloud.google.com/speech-to-text/v2/docs/reference/rest/v2/StreamingRecognitionResult)

スニペットは `voiceTranscriptRevisions` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
