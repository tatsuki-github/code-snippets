# cloudevents-inbox-routing

CloudEventsの構造化JSONから、許可された送信元と種類のイベントをルーティングします。 [公開募集](https://www.br.freelancer.com/projects/backend-development/backend-event-streaming-service)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

別サービスの同一IDを区別し、未知の送信元やイベント型を取り込み対象から外します。

CloudEvents 1.0の構造化JSONを対象にします。sourceは送信元の自己申告なので、搬送路の認証を先に行い、sourceとidを組にして重複排除します。 [公式仕様](https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/formats/json-format.md)

スニペットは `cloudEventRoute` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
