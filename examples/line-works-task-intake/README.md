# line-works-task-intake

LINE WORKSとタスク管理を連携する公開募集から、Botへの入力受付を切り出しました。 [募集要項](https://crowdworks.jp/public/jobs/13554585)

Node.js 22以上で実行できます。サンプルの署名・API応答はローカルで生成し、外部サービスの認証情報は不要です。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

Bot ID・署名・ドメインIDを確認し、テキストイベントを担当者のIDとともに返します。タスク管理サービスへの書き込みや送信APIは別工程です。 [公式仕様](https://developers.worksmobile.com/jp/docs/bot-callback)

処理は `lineWorksCallback` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
