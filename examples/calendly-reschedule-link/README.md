# calendly-reschedule-link

Calendlyの署名検証済みWebhookから、予約・取消・再予約に必要な招待者IDと関連URIを取り出します。 [公開募集](https://www.freelancer.com/projects/api-integration/api-integration-calendly-outlook-crm)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

再予約前の取消と再予約後の作成を別々に分類し、相互に関連付けます。

イベントを招待者URI単位で保存します。再予約の取消と作成は到着順に依存せず処理し、既にキャンセルされた招待者を古い作成通知で復活させないようにします。 [公式仕様](https://developer.calendly.com/docs/api-guides/see-how-webhook-payloads-change-when-invitees-reschedule-events)

スニペットは `calendlyInviteeChange` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
