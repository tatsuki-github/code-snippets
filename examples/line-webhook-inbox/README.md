# line-webhook-inbox

LINEの翻訳ボット開発の公開募集から、Webhookを受信して業務処理へ渡す部分を切り出しました。 [募集要項](https://crowdworks.jp/public/jobs/13419608)

Node.js 22.13以上で実行できます。サンプルの署名・API応答はローカルで生成し、外部サービスの認証情報は不要です。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルでは署名済みのイベント2件を受信し、同じイベントIDの再送を2件とも重複として扱います。SQLiteに保存するのはイベントID・種類・時刻だけです。実運用の業務処理や送信取消の反映は、保存する情報に合わせて実装します。 [公式仕様](https://developers.line.biz/en/docs/messaging-api/receiving-messages/)

処理は `lineWebhookInbox` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
