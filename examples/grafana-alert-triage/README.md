# grafana-alert-triage

Grafanaのアラート通知から、発報・解消の処理キーと通知に含まれなかった件数を取り出します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Grafana-Part-Time-Remote_~022087311016997771417/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

同じアラートの再配送をまとめ、同一アラートの発報と解消は別々に扱います。

認証済みの既定Webhookペイロードが対象です。欠落件数が正の場合は全状態を置換せず、監視側から再取得します。永続的な重複排除は利用先で行います。 [公式仕様](https://grafana.com/docs/grafana/latest/alerting/configure-notifications/manage-contact-points/integrations/webhook-notifier/)

スニペットは `grafanaAlertBatch` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
