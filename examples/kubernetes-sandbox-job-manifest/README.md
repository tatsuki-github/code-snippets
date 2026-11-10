# kubernetes-sandbox-job-manifest

許可済みイメージとRuntimeClassを固定し、Podの特権、ホストとの共有、リソースを制限したJobを生成します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

RuntimeClassの実体とnamespaceのegress制御はクラスタ管理側で設定します。Jobが起動できることはクラスタ内で確認します。 [公式仕様](https://kubernetes.io/docs/concepts/security/pod-security-standards/)

スニペットは `kubernetesSandboxJobManifest` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
