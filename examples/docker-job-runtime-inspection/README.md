# docker-job-runtime-inspection

Docker inspectの出力を読み、起動前にネットワーク、特権、マウント、制約の設定を照合します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

隔離ジョブ用の限定した設定を検査します。検証後は対象のコンテナIDで開始し、ランタイム選定とホスト分離を別途行います。 [公式仕様](https://docs.docker.com/engine/containers/run/)

スニペットは `dockerJobRuntimeInspection` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
