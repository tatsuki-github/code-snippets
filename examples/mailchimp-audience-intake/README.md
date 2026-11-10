# mailchimp-audience-intake

Mailchimpのフォーム形式の購読通知から、登録済みリストの変更を抽出します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/WordPress-Mailchimp-Specialist-Signup-Forms-Audience-Segmentation_~022110456869362016297/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

同意を取り消した連絡先を抽出し、別リストや値の重複したパラメーターを拒否します。

呼び出し前にHTTPSで非公開のコールバックを認証します。イベントは同期のきっかけに使い、Mailchimp APIで最新の購読状態を確認します。 [公式仕様](https://mailchimp.com/developer/marketing/guides/sync-audience-data-webhooks/)

スニペットは `mailchimpAudienceWebhook` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
