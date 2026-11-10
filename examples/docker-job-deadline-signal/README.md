# docker-job-deadline-signal

期限・キャンセルで停止要求を送り、同じ試行が停止猶予を超えた場合だけ強制終了を選びます。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

停止時刻は要求が永続化された値を渡します。Docker操作は試行に対応する不変のコンテナIDで行います。 [公式仕様](https://docs.docker.com/reference/cli/docker/container/stop/)

スニペットは `dockerJobDeadlineSignal` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
