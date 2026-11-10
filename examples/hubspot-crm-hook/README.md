# hubspot-crm-hook

HubSpotから届くCRM通知を、生のURI・本文・ミリ秒タイムスタンプで検証します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/HubSpot-CRM-Customer-Service-API-Integration-Specialist_~022094006964642128309/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

URLに含まれる `%2F` だけを対象文字として復号し、`%26` は保持します。本文が変わると同じ署名でも失敗します。

公開URIは信頼済みの設定と生のリクエストターゲットから復元します。受信サイズ制限とイベントの重複排除は利用先で行います。 [公式仕様](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/request-validation)

スニペットは `hubspotWebhookV3` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
