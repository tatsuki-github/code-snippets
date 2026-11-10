# voice-barge-in-playback

利用者が話し始めたとき、現在の応答を停止し、実際に再生された位置で会話履歴を切り詰めます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Voice-Agent-Developer-Needed-Phone-Answering-Appointment-Booking-Google-Calendar-Integration_~022109699101149695284/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

再生確定時刻はクライアントまたは音声ゲートウェイで測ります。clear後に返る確認は再生完了として数えません。 [公式仕様](https://www.twilio.com/docs/voice/media-streams/websocket-messages#send-a-clear-message)

スニペットは `voiceBargeIn` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
