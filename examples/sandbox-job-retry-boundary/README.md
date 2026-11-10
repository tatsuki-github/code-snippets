# sandbox-job-retry-boundary

コンテナの起動失敗と処理中断を区別し、書き込みの結果が不明な場合は照会に回します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

副作用の有無は実行台帳と外部サービスの確定情報から判定します。再試行する場合も同じ操作キーを使用します。 [公式仕様](https://docs.docker.com/engine/containers/run/)

スニペットは `sandboxJobRetryBoundary` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
