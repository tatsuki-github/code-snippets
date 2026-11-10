# docker-job-exit-outcome

Dockerの状態を使って、ジョブ自身の終了コード、OOM、起動エラー、キャンセルを区別します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

終了コード137だけではOOMと判定しません。キャンセルは実行台帳から渡します。 [公式仕様](https://docs.docker.com/engine/containers/run/)

スニペットは `dockerJobExitOutcome` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
