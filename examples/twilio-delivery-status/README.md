# twilio-delivery-status

TwilioのSMS自動化と外部CRM連携の公開募集から、配信結果を反映する部分を切り出しました。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Twilio-Consultant_~022099600090460110984/)

Node.js 22以上で実行できます。サンプルの署名・API応答はローカルで生成し、外部サービスの認証情報は不要です。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルでは配信済みのSMSに遅れて届いた送信済み通知を無視します。異なる終端状態は競合として返し、実運用では同じSIDの状態を原子的に保存します。 [公式仕様](https://www.twilio.com/docs/messaging/guides/track-outbound-message-status)

処理は `twilioSmsStatus` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
