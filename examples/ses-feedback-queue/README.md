# ses-feedback-queue

Amazon SESのバウンス・苦情処理を自動化する公開募集から、通知に基づく配信抑止の判定を切り出したダミー案件です。 [募集要項](https://www.fr.freelancer.com/projects/amazon-web-services/amazon-ses-bounce-automations-using)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルでは恒久バウンスと単一宛先の苦情を抑止候補にし、複数宛先の苦情を要確認、一時的な失敗を無視に分類します。認証済みの配送経路で取り出したSES通知を入力とし、実際の抑止リストへの書き込みは別工程です。 [公式仕様](https://docs.aws.amazon.com/ses/latest/dg/notification-contents.html)

処理は `sesEmailFeedback` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
