# kubernetes-job-network-policy

ジョブPodの受信を遮断し、指定したnamespaceとPodラベルの組にだけTCP送信を許可します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

NetworkPolicyは加算されるため、別ポリシーで追加の許可がない専用namespaceを使います。DNSが必要な場合は別ルールを追加します。 [公式仕様](https://kubernetes.io/docs/concepts/services-networking/network-policies/)

スニペットは `kubernetesJobNetworkPolicy` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
