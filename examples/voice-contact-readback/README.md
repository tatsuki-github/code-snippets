# voice-contact-readback

音声認識した折り返し番号を本人の再入力と照合し、古い会話の確認を拒否します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Voice-Agent-Developer-Needed-Phone-Answering-Appointment-Booking-Google-Calendar-Integration_~022109699101149695284/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

数字へ転写済みの番号だけを扱います。認証や電話番号の実在確認には使わず、ログには番号末尾だけを残します。 [公式仕様](https://www.twilio.com/docs/voice/twiml/gather)

スニペットは `voiceContactReadback` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
