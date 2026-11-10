# kubernetes-runtime-overhead-budget

コンテナ要求とRuntimeClassのPodオーバーヘッドを合算し、利用可能なCPU・メモリ・Pod枠で並列数を求めます。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

通常コンテナだけの同型Podを想定します。initコンテナや配置制約はスケジューラー側で扱います。 [公式仕様](https://kubernetes.io/docs/concepts/scheduling-eviction/pod-overhead/)

スニペットは `kubernetesRuntimeOverheadBudget` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
