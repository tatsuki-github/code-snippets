# calendar-booking-sync

予約サイトとGoogle Calendarの同期を求める公開募集から、予約側に予定を取り込む部分を切り出しました。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Add-Online-Booking-Existing-Website-Google-Calendar-Sync_~022098012244168975505/)

Node.js 22以上で実行できます。サンプルの署名・API応答はローカルで生成し、外部サービスの認証情報は不要です。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルでは差分の2ページ目で410が返り、途中までの結果を捨てて全件取得します。全件モードではカレンダー別のスナップショットを置換し、差分とトークンは同じトランザクションで保存します。 [公式仕様](https://developers.google.com/workspace/calendar/api/guides/sync)

処理は `googleCalendarSync` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
