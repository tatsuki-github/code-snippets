# line-reminder-retry

LINE見守りサービスの公開募集から、自動リマインダー送信の再試行を切り出しました。 [募集要項](https://crowdworks.jp/public/jobs/13588461)

Node.js 22以上で実行できます。サンプルの署名・API応答はローカルで生成し、外部サービスの認証情報は不要です。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルは初回503、次に受理済みID付きの409を返すLINE APIを模擬します。初回前に宛先・本文・UUID・時刻を永続化し、同じジョブに再利用します。結果はLINEプラットフォームの受理状況です。 [公式仕様](https://developers.line.biz/en/docs/messaging-api/retrying-api-request/)

処理は `linePushRetry` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
