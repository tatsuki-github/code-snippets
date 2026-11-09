# event-ical

イベントサービス開発の公開募集から、参加予定をカレンダーへ追加するための `.ics` 書き出しを切り出したダミー案件です。終日とUTC時刻指定の単発予定を、UTF-8のiCalendarファイルに変換します。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Development_~022092685364653544859/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/events.json 2026-11-10T00:00:00Z > /tmp/events.ics
```

サンプルには11月14日と15日の終日イベントと、15日10:00〜11:00（日本時間）のイベントが入っています。終日の終了日は排他的なので、14日と15日のイベントには16日を指定します。タイトルや説明の日本語、改行、区切り文字も保持します。 [iCalendar仕様](https://www.rfc-editor.org/rfc/rfc5545.html)

入力は予定1件以上のJSON配列です。予定ごとに安定した `uid` と `summary`、`start`、`end` を指定し、第2引数には秒精度のUTC日時を `DTSTAMP` として渡します。対象はファイルの書き出しです。

変換処理は `eventIcal` に分離しています。ルートでMCPをビルドした後、案件ディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
