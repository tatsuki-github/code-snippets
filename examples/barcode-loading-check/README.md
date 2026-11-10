# barcode-loading-check

資材倉庫のバーコードによる入荷・積み込み検品から、予定とスキャン記録の照合を切り出したダミー案件です。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Simple-Barcode-Receiving-Loading-Verification-App_~022104328650611903736/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scans.json
```

サンプルは予定3個体のうち2個体を受理し、不足・二重読み取り・予定外を各1件、同一イベントの再送を1件報告します。

予定は個体ごとに異なるバーコードです。同じ `eventId` とバーコードの組は再送とみなし、同じ `eventId` に別の値が来た場合は入力エラーです。CLIは照合完了で `0`、差異ありで `1`、入力エラーで `2` を返します。

変換・検証は `scanAudit` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
