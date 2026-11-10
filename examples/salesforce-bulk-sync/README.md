# salesforce-bulk-sync

外部CRMからSalesforceへレコードを同期する公開募集から、外部IDでの一括upsertを切り出したダミー案件です。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Salesforce-Integration-Specialist_~022103988044485495349/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルは外部ID `0007` を保ったUTF-8 CSVを作り、模擬APIに対してジョブ作成、CSV送信、UploadCompleteを順に行います。アップロード後のレコード別結果や再開処理は別工程です。 [公式仕様](https://developer.salesforce.com/docs/platform/api-asynch/guide/walkthrough-upsert.html)

変換・検証を `salesforceBulkUpsert` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
