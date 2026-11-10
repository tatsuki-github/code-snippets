# sqs-batch-recovery

CRMミドルウェアの公開募集から、AWS SQSとLambdaによるバックグラウンド更新を切り出しました。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Performance-Optimization-Feature-Development-for-CRM-Middleware-Node-TypeScript-Claude_~022115891089612017267/)

Node.js 22以上で実行できます。ローカルの架空データを使います。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

3件のうち2件目で顧客IDが欠けています。標準キューは3件目も処理し、2件目だけを再試行対象にします。FIFOキューはそこで処理を止め、2件目と未処理の3件目を再試行対象にします。

実運用ではLambdaのイベントソースマッピングで `ReportBatchItemFailures` を有効化し、再配信を想定して更新を冪等にします。キューには可視性タイムアウトとデッドレターキューを設定します。 [AWSの公式仕様](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-errorhandling.html)

利用するスニペットは `sqsBatch` です。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
