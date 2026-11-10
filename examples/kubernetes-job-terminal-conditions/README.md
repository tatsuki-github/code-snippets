# kubernetes-job-terminal-conditions

Jobの早期判定と全Pod停止後の終了条件を分け、成果物回収に進める時点を判定します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

コントローラーの終端条件を監視します。watch切断時は再取得し、リソースバージョンをKubernetes APIの仕様に沿って扱います。 [公式仕様](https://kubernetes.io/docs/concepts/workloads/controllers/job/)

スニペットは `kubernetesJobTerminalConditions` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
