# voice-booking-slot-hold

同じ枠を複数の通話が予約しないよう、確定枠と有効な仮押さえを照合します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Voice-Agent-Developer-Needed-Phone-Answering-Appointment-Booking-Google-Calendar-Integration_~022109699101149695284/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

時刻はUTCのミリ秒です。検索と仮押さえは同じトランザクションで実行し、空き枠確定後にカレンダーを更新します。 [公式仕様](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query)

スニペットは `voiceBookingHold` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
