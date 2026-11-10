# voice-vad-utterance-boundaries

短いノイズで応答を開始しないよう、連続フレームのVADスコアから発話の開始・終了を求めます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Voice-Agent-Developer-Needed-Phone-Answering-Appointment-Booking-Google-Calendar-Integration_~022109699101149695284/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

VADモデルの推定済みスコアを入力します。固定20msフレーム用の例で、途切れた音声は別区間として処理します。 [公式仕様](https://webrtc.googlesource.com/src/+/refs/heads/main/modules/audio_processing/)

スニペットは `voiceVadHysteresis` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
