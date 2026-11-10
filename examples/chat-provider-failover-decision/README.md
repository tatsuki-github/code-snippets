# chat-provider-failover-decision

モデル接続が失敗したとき、既に受理・配信した応答の二重生成を避けて再試行を判断します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Enterprise-Platform-Programme-Platform-Engineering-LLM-Implementation-and-MLOps_~022107122176048446459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

受理有無は通信層の確実な結果を渡します。結果不明や出力済みの応答は自動で別モデルへ切り替えません。 [公式仕様](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2)

スニペットは `chatProviderFailover` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
