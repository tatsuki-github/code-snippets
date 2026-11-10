# microvm-network-allowlist

必要な送信先だけをVercel Sandboxの許可ホストに変換し、ワイルドカードや未承認ホストを拒否します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

承認済みホストは管理側の設定から読み込みます。許可範囲はTLSのSNI単位です。共有ホスティングでHTTPのHostやAPIパスを固定する場合は、リクエストを書き換えるルールや専用プロキシを使います。 [公式仕様](https://vercel.com/docs/sandbox/concepts/firewall)

スニペットは `microvmNetworkAllowlist` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
