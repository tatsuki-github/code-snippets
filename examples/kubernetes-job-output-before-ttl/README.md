# kubernetes-job-output-before-ttl

実行時のUIDと回収台帳を照合し、成果物の回収・確定済み・削除間際を区別します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

TTLに近い場合は成果物を別ストレージへ保存済みか確認し、Pod内ファイルだけに依存しない構成にします。 [公式仕様](https://kubernetes.io/docs/concepts/workloads/controllers/ttlafterfinished/)

スニペットは `kubernetesJobOutputBeforeTtl` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
