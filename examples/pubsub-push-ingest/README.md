# pubsub-push-ingest

認証済みPub/Sub Pushのラップを検証し、メッセージIDと生バイトを取り出します。 [公開募集](https://www.freelancer.com/projects/google-cloud-platform/gbq-pub-sub-integration-expert)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サブスクリプションが一致するメッセージのBase64を展開し、別のサブスクリプションは拒否します。

PushエンドポイントでGoogle署名済みOIDCトークンとaudience・サービスアカウントを先に検証します。データを永続化してから成功応答を返します。 [公式仕様](https://cloud.google.com/pubsub/docs/push)

スニペットは `pubsubPush` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
