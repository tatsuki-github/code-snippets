# telegram-text-intake

Telegram BotのWebhookから、認証済みテキストと重複排除用のupdate_idを取り出します。 [公開募集](https://www.freelancer.com/projects/api-developmet/webhook-based-telegram-bot-development)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

負のチャットIDを持つグループの日本語メッセージを扱い、誤ったトークンや画像の更新を分けます。

setWebhook の secret_token を設定します。チャットや送信者の利用権限、update_id の永続的な重複排除は処理側で行います。 [公式仕様](https://core.telegram.org/bots/api#setwebhook)

スニペットは `telegramTextWebhook` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
